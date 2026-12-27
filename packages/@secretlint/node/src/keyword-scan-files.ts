/**
 * The work of a worker thread: read files, detect the content type, and scan them for the keywords of the rules.
 *
 * It does not import rules or config: a worker needs only the keyword scan of `@secretlint/core`.
 * The main thread and the workers share the list of the files and a SharedArrayBuffer,
 * and each thread claims the next files until no file is left.
 * So a thread that starts late, or that fails, only handles fewer files.
 *
 * A worker also checks the lines that have a keyword, with the regular expressions that the plan has as data.
 * It hands the bytes of a file to the main thread only if a rule runs for the file,
 * so the main thread does not read that file again.
 */
import fs from "node:fs";
import {
    createKeywordScanner,
    type KeywordScanner,
    type KeywordScanGuardCount,
    type KeywordScanLineTests,
    type KeywordScanPlan,
    type KeywordScanResult,
} from "@secretlint/core/keyword-scan";
import { detectContentType } from "@secretlint/source-creator";

/**
 * The state of a file in the shared buffer
 */
export const FileScanState = {
    /**
     * No worker handled the file, or a worker could not read it. The main thread lints the file by itself
     */
    NotScanned: 0,
    /**
     * A worker read the file, and no rule runs for it: the result has no messages
     */
    NoMessages: 1,
    /**
     * A worker hands the bytes of the file to the main thread
     */
    Handed: 2,
    /**
     * A worker found that the file is binary. The main thread lints it, and reads it only if a rule reads its content
     */
    Binary: 3,
} as const;
/**
 * The number of the files that a thread claims at once
 */
export const CLAIM_SIZE = 32;
const INITIAL_BUFFER_SIZE = 64 * 1024;
const INITIAL_BATCH_SIZE = 256 * 1024;
/**
 * A batch is handed before it gets larger than this size, so that a claim of large files is not one large batch.
 * A file larger than this size is a batch by itself
 */
export const MAX_BATCH_SIZE = 1024 * 1024;
/**
 * A file larger than this size is scanned in parts of this size, so a large file does not need memory of its size
 */
export const FILE_PART_SIZE = 512 * 1024;
const LINE_FEED = 0x0a;
/**
 * The layout of the shared buffer: Int32 values, and then one byte of state for each file
 */
const NEXT_INDEX = 0;
const PENDING_BYTES = 1;
const HEADER_SIZE = 8;

export type SharedScanState = {
    /**
     * Claim the next files. It returns the index of the first file, which is not less than the number of the files
     * if no file is left
     */
    claim(): number;
    /**
     * The number of the files that the threads claimed
     */
    claimedCount(): number;
    readonly states: Uint8Array;
    /**
     * The bytes that the workers handed and the main thread has not linted yet
     */
    addPendingBytes(bytes: number): void;
    /**
     * true if the workers handed bytes that the main thread has not linted yet
     */
    hasPendingBytes(): boolean;
    /**
     * Wait while the pending bytes are more than the limit. Only a worker thread can wait
     */
    waitForPendingBytes(limit: number): void;
};
export const createSharedScanBuffer = (fileCount: number): SharedArrayBuffer => {
    return new SharedArrayBuffer(HEADER_SIZE + fileCount);
};
export const openSharedScanState = (shared: SharedArrayBuffer, fileCount: number): SharedScanState => {
    const header = new Int32Array(shared, 0, HEADER_SIZE / 4);
    return {
        claim: () => Atomics.add(header, NEXT_INDEX, CLAIM_SIZE),
        claimedCount: () => Math.min(Atomics.load(header, NEXT_INDEX), fileCount),
        states: new Uint8Array(shared, HEADER_SIZE),
        addPendingBytes(bytes) {
            Atomics.add(header, PENDING_BYTES, bytes);
            Atomics.notify(header, PENDING_BYTES);
        },
        hasPendingBytes: () => Atomics.load(header, PENDING_BYTES) > 0,
        waitForPendingBytes(limit) {
            while (true) {
                const pending = Atomics.load(header, PENDING_BYTES);
                if (pending <= limit) {
                    return;
                }
                // The timeout is for a main thread that stops reading: the worker checks again
                Atomics.wait(header, PENDING_BYTES, pending, 1000);
            }
        },
    };
};

/**
 * The paths of the files in memory that the threads share, so that a worker does not have its own copy of the list.
 */
export type SharedFilePaths = {
    /**
     * The UTF-8 bytes of all paths, one after another
     */
    bytes: SharedArrayBuffer;
    /**
     * Int32 values: where each path ends in `bytes`
     */
    ends: SharedArrayBuffer;
};
export const createSharedFilePaths = (filePathList: readonly string[]): SharedFilePaths => {
    // A path of Windows can have a lone surrogate, which UTF-8 can not have.
    // It is shared as an empty path: a worker can not read it, so the main thread lints the file
    const paths = filePathList.map((filePath) => (filePath.isWellFormed() ? filePath : ""));
    const bytes = new SharedArrayBuffer(paths.reduce((total, filePath) => total + Buffer.byteLength(filePath), 0));
    const ends = new SharedArrayBuffer(paths.length * Int32Array.BYTES_PER_ELEMENT);
    const bytesView = Buffer.from(bytes);
    const endsView = new Int32Array(ends);
    let end = 0;
    paths.forEach((filePath, index) => {
        end += bytesView.write(filePath, end);
        endsView[index] = end;
    });
    return { bytes, ends };
};
const openSharedFilePaths = (shared: SharedFilePaths): { count: number; pathOf(fileIndex: number): string } => {
    const bytes = Buffer.from(shared.bytes);
    const ends = new Int32Array(shared.ends);
    return {
        count: ends.length,
        pathOf: (fileIndex) => bytes.toString("utf8", fileIndex === 0 ? 0 : ends[fileIndex - 1], ends[fileIndex]),
    };
};

/**
 * What a thread does at a time, for the profile:
 *
 * - "open": open a file and get its size
 * - "read": read the bytes, decide if they are text, and close the file
 * - "scan": scan the bytes for the keywords, and check the lines that have a keyword
 * - "wait": wait until the main thread has linted the handed files
 * - "other": everything else
 */
export type ThreadStage = "open" | "read" | "scan" | "wait" | "other";
export type ThreadStageTimes = Record<ThreadStage, { count: number; duration: number; maxDuration: number }>;
/**
 * The timer of a thread. It measures the elapsed time (wall clock time) of the stages.
 * The thread is always in one stage, so the times of the stages add up to the time of the thread.
 * It is created only for the profile
 */
export type ThreadStageTimer = {
    /**
     * End the current stage, and start this stage
     */
    enter(stage: ThreadStage): void;
    /**
     * Add the bytes of a file that the thread read. Each file is added once
     */
    addBytes(bytes: number): void;
    /**
     * The totals until now
     */
    totals(): { stages: ThreadStageTimes; bytes: number };
};
export const createThreadStageTimer = (now: () => number = () => performance.now()): ThreadStageTimer => {
    const stages: ThreadStageTimes = {
        open: { count: 0, duration: 0, maxDuration: 0 },
        read: { count: 0, duration: 0, maxDuration: 0 },
        scan: { count: 0, duration: 0, maxDuration: 0 },
        wait: { count: 0, duration: 0, maxDuration: 0 },
        other: { count: 0, duration: 0, maxDuration: 0 },
    };
    let bytes = 0;
    let current = stages.other;
    let enteredAt = now();
    const endCurrent = () => {
        const time = now();
        const duration = time - enteredAt;
        current.duration += duration;
        if (duration > current.maxDuration) {
            current.maxDuration = duration;
        }
        enteredAt = time;
    };
    return {
        enter(stage) {
            endCurrent();
            current = stages[stage];
            current.count++;
        },
        addBytes(length) {
            bytes += length;
        },
        totals() {
            endCurrent();
            return { stages, bytes };
        },
    };
};

/**
 * What a thread gets when it reads a file that it claimed:
 *
 * - The bytes, if the file is text and a rule may run for it
 * - "no-messages", if the file is text and the scan in parts found that no rule runs for it
 * - "binary", if the file is binary. Most rules for binary files check only the file name, so nobody needs the bytes yet
 */
export type ClaimedFile = Buffer | "no-messages" | "binary";
/**
 * Read the file into the buffer from `length`, until the buffer is full or the file ends.
 * Return the number of the bytes that the buffer has
 */
const fillBuffer = (fd: number, buffer: Buffer, length: number, position: number): number => {
    while (length < buffer.length) {
        // Only a read of 0 bytes is the end of the file. See createFileSourceReader() of source-creator
        const bytesRead = fs.readSync(fd, buffer, length, buffer.length - length, position);
        if (bytesRead === 0) {
            break;
        }
        length += bytesRead;
        position += bytesRead;
    }
    return length;
};
/**
 * Create a function that reads a file for the thread that claimed it.
 * The workers and the main thread read the files with it, so they need the same memory for a file.
 *
 * - A file up to {@link FILE_PART_SIZE} is read into a buffer that is reused:
 *   the content is available until the next file is read
 * - A larger text file is scanned for the keywords in parts. It is read as a whole, into its own memory,
 *   only if a rule may run for it. So the memory of a thread does not depend on the largest file that it has read
 */
export const createClaimedFileReader = ({
    plan,
    getScanner,
    timer,
}: {
    plan: KeywordScanPlan;
    getScanner: () => KeywordScanner;
    /**
     * The timer of the thread, for the profile. The thread is in the stage "other" when the file is read
     */
    timer?: ThreadStageTimer | undefined;
}): ((filePath: string) => ClaimedFile) => {
    // The memory of the parts. It is created for the first large file
    let part: Buffer | undefined;
    /**
     * Scan a large file in parts. A part ends after its last line feed, so that no line is cut,
     * and the rest of it is moved to the start of the next part.
     * It returns "whole" if the whole file has to be read. The position of the file does not change
     */
    const scanInParts = (fd: number, filePath: string): "no-messages" | "binary" | "whole" => {
        part ??= Buffer.allocUnsafeSlow(FILE_PART_SIZE);
        // Where the part starts in the file
        let offset = 0;
        let length = fillBuffer(fd, part, 0, 0);
        if (detectContentType(filePath, part.subarray(0, length)) === "binary") {
            timer?.addBytes(length);
            return "binary";
        }
        if (!plan.requiresKeyword || !getScanner().scansInParts) {
            return "whole";
        }
        while (true) {
            // Only the last part is not full
            const isLast = length < part.length;
            const end = isLast ? length : part.lastIndexOf(LINE_FEED, length - 1) + 1;
            if (end === 0 && !isLast) {
                // A line is longer than a part
                return "whole";
            }
            timer?.enter("scan");
            const { runsRules } = getScanner().scan(part.subarray(0, end), { offset });
            timer?.enter("read");
            if (runsRules) {
                return "whole";
            }
            if (isLast) {
                timer?.addBytes(offset + length);
                return "no-messages";
            }
            const restLength = length - end;
            part.copyWithin(0, end, length);
            offset += end;
            length = fillBuffer(fd, part, restLength, offset + restLength);
        }
    };
    // The buffer that is reused for the files. It does not grow for a large file
    let sharedBuffer = Buffer.allocUnsafeSlow(INITIAL_BUFFER_SIZE);
    const readFile = (filePath: string): ClaimedFile => {
        const fd = fs.openSync(filePath, "r");
        try {
            const size = fs.fstatSync(fd).size;
            timer?.enter("read");
            let buffer = sharedBuffer;
            if (size > FILE_PART_SIZE) {
                const result = scanInParts(fd, filePath);
                if (result !== "whole") {
                    return result;
                }
                buffer = Buffer.allocUnsafeSlow(size);
            }
            let length = 0;
            while (true) {
                if (length === buffer.length) {
                    const grown = Buffer.allocUnsafeSlow(buffer.length * 2);
                    buffer.copy(grown, 0, 0, length);
                    buffer = grown;
                }
                // Only a read of 0 bytes is the end of the file. See createFileSourceReader() of source-creator
                const bytesRead = fs.readSync(fd, buffer, length, buffer.length - length, null);
                if (bytesRead === 0) {
                    break;
                }
                length += bytesRead;
                if (length === size) {
                    break;
                }
            }
            if (buffer.length <= FILE_PART_SIZE) {
                sharedBuffer = buffer;
            }
            const content = buffer.subarray(0, length);
            timer?.addBytes(length);
            return detectContentType(filePath, content) === "binary" ? "binary" : content;
        } finally {
            fs.closeSync(fd);
        }
    };
    if (timer === undefined) {
        return readFile;
    }
    return (filePath) => {
        timer.enter("open");
        try {
            return readFile(filePath);
        } finally {
            timer.enter("other");
        }
    };
};

/**
 * The files of one claim that a worker hands to the main thread
 */
export type HandedFiles = {
    /**
     * The bytes of all files of the batch, one after another
     */
    bytes: ArrayBuffer;
    files: {
        fileIndex: number;
        /**
         * Where the file is in `bytes`
         */
        offset: number;
        byteLength: number;
        /**
         * The result of the keyword scan. undefined if the file has no keyword.
         * A file that a worker hands is text
         */
        keywordScanResult: KeywordScanResult | undefined;
    }[];
};
export type WorkerMessage =
    | { type: "files"; batch: HandedFiles }
    | {
          type: "done";
          /**
           * The number of the files that the worker read
           */
          scannedCount: number;
          /**
           * The time that the worker took, in milliseconds
           */
          duration: number;
          /**
           * The tests of lines for each pattern. It is empty without the profile
           */
          lineTests: KeywordScanLineTests[];
          /**
           * The places of each keyword with a guard. It is empty without the profile
           */
          guardCounts: KeywordScanGuardCount[];
          /**
           * When the worker started, in milliseconds of `performance.timeOrigin + performance.now()`.
           * The origin of `performance.now()` is different in each thread
           */
          startedAt: number;
          /**
           * The time of each stage and the bytes of the files. undefined without the profile
           */
          timer: ReturnType<ThreadStageTimer["totals"]> | undefined;
      };
export type WorkerData = {
    plan: KeywordScanPlan;
    filePaths: SharedFilePaths;
    shared: SharedArrayBuffer;
    /**
     * A worker waits while the main thread has more bytes than this to lint
     */
    pendingBytesLimit: number;
    /**
     * true if the worker measures the tests of lines for the profile
     */
    profile: boolean;
};

export const scanFilesInWorker = (
    { plan, filePaths, shared, pendingBytesLimit, profile }: WorkerData,
    post: (message: WorkerMessage, transfer: ArrayBuffer[]) => void,
): void => {
    const startTime = performance.now();
    const timer = profile ? createThreadStageTimer() : undefined;
    const scanner = createKeywordScanner(plan, { profile });
    const { count: fileCount, pathOf } = openSharedFilePaths(filePaths);
    const state = openSharedScanState(shared, fileCount);
    const readFile = createClaimedFileReader({ plan, getScanner: () => scanner, timer });
    const waitForMainThread = () => {
        timer?.enter("wait");
        state.waitForPendingBytes(pendingBytesLimit);
        timer?.enter("other");
    };
    let scannedCount = 0;
    while (true) {
        waitForMainThread();
        const start = state.claim();
        if (start >= fileCount) {
            post(
                {
                    type: "done",
                    scannedCount,
                    duration: performance.now() - startTime,
                    lineTests: scanner.lineTests(),
                    guardCounts: scanner.takeGuardCounts(),
                    startedAt: performance.timeOrigin + startTime,
                    timer: timer?.totals(),
                },
                [],
            );
            return;
        }
        const end = Math.min(start + CLAIM_SIZE, fileCount);
        // The batch has its own memory, because it is moved to the main thread.
        // It is created for the first file that is handed: most claims hand no file
        let batchBytes: Uint8Array<ArrayBuffer> | undefined;
        let batchLength = 0;
        let files: HandedFiles["files"] = [];
        const handBatch = () => {
            if (batchBytes === undefined) {
                return;
            }
            const bytes = batchBytes.buffer;
            // Count the memory that is moved, which can be more than the bytes of the files.
            // The main thread subtracts the same number after it lints the batch
            state.addPendingBytes(bytes.byteLength);
            post({ type: "files", batch: { bytes, files } }, [bytes]);
            batchBytes = undefined;
            batchLength = 0;
            files = [];
        };
        for (let fileIndex = start; fileIndex < end; fileIndex++) {
            const filePath = pathOf(fileIndex);
            let content: ClaimedFile;
            try {
                content = readFile(filePath);
            } catch {
                // The state stays NotScanned: the main thread reads the file and reports the error
                continue;
            }
            scannedCount++;
            if (content === "no-messages") {
                state.states[fileIndex] = FileScanState.NoMessages;
                continue;
            }
            if (content === "binary") {
                state.states[fileIndex] = FileScanState.Binary;
                continue;
            }
            const byteLength = content.length;
            timer?.enter("scan");
            const scan = scanner.scan(content);
            timer?.enter("other");
            if (!scan.runsRules && plan.requiresKeyword) {
                // No rule runs for the file
                state.states[fileIndex] = FileScanState.NoMessages;
                continue;
            }
            if (batchLength > 0 && batchLength + byteLength > MAX_BATCH_SIZE) {
                handBatch();
                waitForMainThread();
            }
            batchBytes ??= new Uint8Array(new ArrayBuffer(Math.max(INITIAL_BATCH_SIZE, byteLength)));
            if (batchLength + byteLength > batchBytes.length) {
                // The files fit in the max size here, because a batch that does not fit is already handed
                const grown = new Uint8Array(
                    new ArrayBuffer(
                        Math.max(Math.min(batchBytes.length * 2, MAX_BATCH_SIZE), batchLength + byteLength),
                    ),
                );
                grown.set(batchBytes.subarray(0, batchLength));
                batchBytes = grown;
            }
            batchBytes.set(content, batchLength);
            // A file without keywords has no result: the main thread knows what the result is
            const keywordScanResult = scan.hasKeyword ? scan : undefined;
            files.push({ fileIndex, offset: batchLength, byteLength, keywordScanResult });
            batchLength += byteLength;
            state.states[fileIndex] = FileScanState.Handed;
        }
        handBatch();
    }
};
