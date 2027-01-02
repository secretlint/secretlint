/**
 * The work of a worker thread: read files, detect the content type, and scan them for the keywords of the rules.
 *
 * It does not import rules or config: a worker needs only the keyword scan of `@secretlint/core`.
 * The main thread and the workers share the list of the files in SharedArrayBuffers,
 * and each thread claims the next files until no file is left.
 * The workers can start before the list is complete: the main thread adds files while they read the first ones.
 * So a thread that starts late, or that fails, only handles fewer files.
 *
 * A worker also tests the regular expressions that the plan has as data, on the lines that have a keyword
 * or on the whole content.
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
    type KeywordScanTables,
} from "@secretlint/core/keyword-scan";
import { detectContentType, isUtf16, toUtf8Bytes } from "@secretlint/source-creator";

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
 * The layout of the shared header: Int32 values
 */
const NEXT_INDEX = 0;
const PENDING_BYTES = 1;
/**
 * The number of the files in the shared list. When the list is complete, it is `~count`, which is negative.
 * One value has both, so that a worker that waits for a change of it can not miss the end of the list
 */
const FILE_COUNT = 2;
/**
 * The number of the workers that started to claim files
 */
const READY_WORKERS = 3;
const HEADER_LENGTH = 4;
/**
 * A worker checks again after this time, in milliseconds, in case that the main thread stopped
 */
const WAIT_TIMEOUT = 1000;

export type SharedScanState = {
    /**
     * Claim the next files. It returns the index of the first file, which is not less than the number of the files
     * if no file is left
     */
    claim(): number;
    /**
     * The number of the files that the threads claimed. It can be more than the number of the files
     */
    claimedCount(): number;
    /**
     * Tell the workers that the list has this number of files. `isComplete`: no file is added after it
     */
    publishFiles(fileCount: number, isComplete: boolean): void;
    /**
     * Wait until the list has the file or is complete, and return the number of the files in the list.
     * Only a worker thread can wait
     */
    waitForFile(fileIndex: number): number;
    /**
     * A worker calls it once, when it is about to claim its first files
     */
    addReadyWorker(): void;
    readyWorkerCount(): number;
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
export const createSharedScanHeader = (): SharedArrayBuffer => {
    return new SharedArrayBuffer(HEADER_LENGTH * Int32Array.BYTES_PER_ELEMENT);
};
export const openSharedScanState = (shared: SharedArrayBuffer): SharedScanState => {
    const header = new Int32Array(shared);
    return {
        claim: () => Atomics.add(header, NEXT_INDEX, CLAIM_SIZE),
        claimedCount: () => Atomics.load(header, NEXT_INDEX),
        publishFiles(fileCount, isComplete) {
            Atomics.store(header, FILE_COUNT, isComplete ? ~fileCount : fileCount);
            Atomics.notify(header, FILE_COUNT);
        },
        waitForFile(fileIndex) {
            while (true) {
                const value = Atomics.load(header, FILE_COUNT);
                if (value < 0) {
                    return ~value;
                }
                if (fileIndex < value) {
                    return value;
                }
                Atomics.wait(header, FILE_COUNT, value, WAIT_TIMEOUT);
            }
        },
        addReadyWorker() {
            Atomics.add(header, READY_WORKERS, 1);
        },
        readyWorkerCount: () => Atomics.load(header, READY_WORKERS),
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
                Atomics.wait(header, PENDING_BYTES, pending, WAIT_TIMEOUT);
            }
        },
    };
};

/**
 * The files in memory that the threads share, so that a worker does not have its own copy of the list.
 * The buffers grow while the main thread adds files.
 */
export type SharedFileList = {
    /**
     * The UTF-8 bytes of all paths, one after another
     */
    readonly bytes: SharedArrayBuffer;
    /**
     * Int32 values: where each path ends in `bytes`
     */
    readonly ends: SharedArrayBuffer;
    /**
     * One byte for each file: a value of {@link FileScanState}
     */
    readonly states: SharedArrayBuffer;
};
/**
 * The files that a list can have. The memory is only reserved for them, and it is used when files are added
 */
export type SharedFileListLimit = { readonly fileCount: number; readonly pathBytes: number };
/**
 * The limit of a list whose files are not known yet
 */
export const MAX_FILE_LIST_LIMIT: SharedFileListLimit = { fileCount: 2 ** 23, pathBytes: 2 ** 30 };
const INITIAL_FILE_LIST_LIMIT: SharedFileListLimit = { fileCount: 4096, pathBytes: 256 * 1024 };

/**
 * A path of Windows can have a lone surrogate, which UTF-8 can not have.
 * It is shared as an empty path: a worker can not read it, so the main thread lints the file
 */
const toSharedPath = (filePath: string): string => (filePath.isWellFormed() ? filePath : "");
export const getFileListLimit = (filePathList: readonly string[]): SharedFileListLimit => {
    return {
        fileCount: filePathList.length,
        pathBytes: filePathList.reduce((total, filePath) => total + Buffer.byteLength(toSharedPath(filePath)), 0),
    };
};
export type SharedFileListWriter = {
    readonly shared: SharedFileList;
    /**
     * The number of the files in the list
     */
    count(): number;
    /**
     * Add a file to the end. It returns false if the list has no space for the file, and then no file is added any more
     */
    add(filePath: string): boolean;
};
/**
 * It throws a RangeError if the platform can not reserve the memory for the limit
 */
export const createSharedFileList = (limit: SharedFileListLimit): SharedFileListWriter => {
    const initialFileCount = Math.min(INITIAL_FILE_LIST_LIMIT.fileCount, limit.fileCount);
    const createBuffer = (byteLength: number, maxByteLength: number) => {
        return new SharedArrayBuffer(byteLength, { maxByteLength });
    };
    const shared: SharedFileList = {
        bytes: createBuffer(Math.min(INITIAL_FILE_LIST_LIMIT.pathBytes, limit.pathBytes), limit.pathBytes),
        ends: createBuffer(
            initialFileCount * Int32Array.BYTES_PER_ELEMENT,
            limit.fileCount * Int32Array.BYTES_PER_ELEMENT,
        ),
        states: createBuffer(initialFileCount, limit.fileCount),
    };
    // A typed array without a length follows the size of the buffer, but a Buffer does not
    const ends = new Int32Array(shared.ends);
    let bytes = Buffer.from(shared.bytes);
    let count = 0;
    let end = 0;
    let isFull = false;
    const grow = (buffer: SharedArrayBuffer, minByteLength: number): boolean => {
        if (minByteLength > buffer.maxByteLength) {
            return false;
        }
        if (minByteLength > buffer.byteLength) {
            buffer.grow(Math.min(Math.max(buffer.byteLength * 2, minByteLength), buffer.maxByteLength));
        }
        return true;
    };
    return {
        shared,
        count: () => count,
        add(filePath) {
            const sharedPath = toSharedPath(filePath);
            // UTF-8 has at most 3 bytes for a code unit of a string. Count the bytes only if they may not fit
            if (end + sharedPath.length * 3 > bytes.length) {
                isFull ||= !grow(shared.bytes, end + Buffer.byteLength(sharedPath));
                bytes = Buffer.from(shared.bytes);
            }
            if (count >= ends.length) {
                isFull ||= !(
                    grow(shared.ends, (count + 1) * Int32Array.BYTES_PER_ELEMENT) && grow(shared.states, count + 1)
                );
            }
            if (isFull) {
                return false;
            }
            end += bytes.write(sharedPath, end);
            ends[count] = end;
            count++;
            return true;
        },
    };
};
const openSharedFileList = (shared: SharedFileList): { pathOf(fileIndex: number): string; states: Uint8Array } => {
    const ends = new Int32Array(shared.ends);
    let bytes = Buffer.from(shared.bytes);
    return {
        states: new Uint8Array(shared.states),
        pathOf(fileIndex) {
            const end = ends[fileIndex] as number;
            if (end > bytes.length) {
                bytes = Buffer.from(shared.bytes);
            }
            return bytes.toString("utf8", fileIndex === 0 ? 0 : ends[fileIndex - 1], end);
        },
    };
};

/**
 * What a thread does at a time, for the profile:
 *
 * - "open": open a file and get its size
 * - "read": read the bytes, decide if they are text, and close the file
 * - "scan": scan the bytes for the keywords, and test the patterns
 * - "wait": wait until the main thread has linted the handed files
 * - "wait-file": wait until the main thread finds the next files
 * - "other": everything else
 */
export type ThreadStage = "open" | "read" | "scan" | "wait" | "wait-file" | "other";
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
     * The totals until `endTime`, on `performance.now()`. The default is now
     */
    totals(endTime?: number): { stages: ThreadStageTimes; bytes: number };
};
/**
 * @param startTime When the thread started, on `performance.now()`. The default is now
 */
export const createThreadStageTimer = (startTime: number = performance.now()): ThreadStageTimer => {
    const stages: ThreadStageTimes = {
        open: { count: 0, duration: 0, maxDuration: 0 },
        read: { count: 0, duration: 0, maxDuration: 0 },
        scan: { count: 0, duration: 0, maxDuration: 0 },
        wait: { count: 0, duration: 0, maxDuration: 0 },
        "wait-file": { count: 0, duration: 0, maxDuration: 0 },
        other: { count: 0, duration: 0, maxDuration: 0 },
    };
    let bytes = 0;
    let current = stages.other;
    let enteredAt = startTime;
    const endCurrent = (time: number) => {
        const duration = time - enteredAt;
        current.duration += duration;
        if (duration > current.maxDuration) {
            current.maxDuration = duration;
        }
        enteredAt = time;
    };
    return {
        enter(stage) {
            endCurrent(performance.now());
            current = stages[stage];
            current.count++;
        },
        addBytes(length) {
            bytes += length;
        },
        totals(endTime = performance.now()) {
            endCurrent(endTime);
            return { stages, bytes };
        },
    };
};

/**
 * What a thread gets when it reads a file that it claimed:
 *
 * - The bytes in UTF-8, if the file is text and a rule may run for it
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
 * - Text in UTF-16 is converted to UTF-8 into its own memory. A larger file in UTF-16 is rare, so it is read as a whole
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
     * and the rest of it is moved to the start of the next part. If a keyword can go over a line feed,
     * the last bytes of the part are moved too, and they are scanned together with the first bytes of the next part.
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
        if (plan.alwaysRunsRules || !getScanner().scansInParts || isUtf16(part)) {
            return "whole";
        }
        const { partOverlap } = getScanner();
        // The bytes before it are the end of the last part, which was scanned
        let start = 0;
        while (true) {
            // Only the last part is not full
            const isLast = length < part.length;
            const end = isLast ? length : part.lastIndexOf(LINE_FEED, length - 1) + 1;
            if (end <= start && !isLast) {
                // A line is longer than a part
                return "whole";
            }
            timer?.enter("scan");
            // The line of a keyword that goes over the end of the last part is not whole here,
            // so any keyword in these few bytes is a reason to read the file as a whole
            const mayRunRules =
                (start > 0 &&
                    getScanner().scan(part.subarray(0, Math.min(start + partOverlap, length)), { offset })
                        .hasKeyword) ||
                getScanner().scan(part.subarray(start, end), { offset: offset + start }).runsRules;
            timer?.enter("read");
            if (mayRunRules) {
                return "whole";
            }
            if (isLast) {
                timer?.addBytes(offset + length);
                return "no-messages";
            }
            start = Math.min(partOverlap, end);
            const nextOffset = end - start;
            part.copyWithin(0, nextOffset, length);
            offset += nextOffset;
            length = fillBuffer(fd, part, length - nextOffset, offset + length - nextOffset);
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
            return detectContentType(filePath, content) === "binary" ? "binary" : toUtf8Bytes(content);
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
     * The bytes of all files of the batch in UTF-8, one after another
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
    /**
     * The tables of the scan, in shared memory. All threads read the same tables
     */
    tables: KeywordScanTables;
    fileList: SharedFileList;
    /**
     * The buffer of `createSharedScanHeader()`
     */
    header: SharedArrayBuffer;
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
    { plan, tables, fileList, header, pendingBytesLimit, profile }: WorkerData,
    post: (message: WorkerMessage, transfer: ArrayBuffer[]) => void,
): void => {
    const startTime = performance.now();
    // The timer starts and ends at the same times as the duration, so the stages add up to the duration
    const timer = profile ? createThreadStageTimer(startTime) : undefined;
    const scanner = createKeywordScanner(plan, { profile, tables });
    const { pathOf, states } = openSharedFileList(fileList);
    const state = openSharedScanState(header);
    const readFile = createClaimedFileReader({ plan, getScanner: () => scanner, timer });
    const waitForMainThread = () => {
        timer?.enter("wait");
        state.waitForPendingBytes(pendingBytesLimit);
        timer?.enter("other");
    };
    let scannedCount = 0;
    state.addReadyWorker();
    while (true) {
        waitForMainThread();
        const start = state.claim();
        timer?.enter("wait-file");
        const fileCount = state.waitForFile(start);
        timer?.enter("other");
        if (start >= fileCount) {
            const endTime = performance.now();
            post(
                {
                    type: "done",
                    scannedCount,
                    duration: endTime - startTime,
                    lineTests: scanner.lineTests(),
                    guardCounts: scanner.takeGuardCounts(),
                    startedAt: performance.timeOrigin + startTime,
                    timer: timer?.totals(endTime),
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
                states[fileIndex] = FileScanState.NoMessages;
                continue;
            }
            if (content === "binary") {
                states[fileIndex] = FileScanState.Binary;
                continue;
            }
            const byteLength = content.length;
            timer?.enter("scan");
            const scan = scanner.scan(content, { isWhole: true });
            timer?.enter("other");
            if (!scan.runsRules && !plan.alwaysRunsRules) {
                // No rule runs for the file
                states[fileIndex] = FileScanState.NoMessages;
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
            states[fileIndex] = FileScanState.Handed;
        }
        handBatch();
    }
};
