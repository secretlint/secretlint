/**
 * Worker threads that read files and scan them for the keywords of the rules, while the main thread lints.
 *
 * The lint of a file has two parts: narrow down (read the file and scan it for the keywords), and run the rules.
 * Most of the time goes to the first part, and it needs no rule. So worker threads without rules do the first part,
 * and hand the bytes and the result of the scan of a file to the main thread only if a rule runs for it.
 * The main thread loads the rules once, and runs them as before.
 *
 * The workers start while the main thread still searches for the files, if the search takes long.
 * After the search, more workers start if the time that the lint takes needs them.
 */
import os from "node:os";
import { Worker } from "node:worker_threads";
import {
    getKeywordScanTables,
    type KeywordScanGuardCount,
    type KeywordScanLineTests,
    type KeywordScanPlan,
} from "@secretlint/core/keyword-scan";
import {
    CLAIM_SIZE,
    createSharedFileList,
    createSharedScanHeader,
    FileScanState,
    getFileListLimit,
    type HandedFiles,
    MAX_FILE_LIST_LIMIT,
    openSharedScanState,
    type SharedFileListLimit,
    type SharedFileListWriter,
    type SharedScanState,
    type ThreadStageTimer,
    type WorkerData,
    type WorkerMessage,
} from "./keyword-scan-files.js";
import debug0 from "debug";

const debug = debug0("@secretlint/node");
/**
 * The time to start a worker thread, in milliseconds. It is a measured value on a 4 vCPU machine: 70-100ms.
 * A worker is started only if the rest of the files take longer than this.
 */
const WORKER_START_COST = 100;
/**
 * The main thread lints alone for this time twice, in milliseconds, and then estimates the rest of the files
 * from the second time. The first time is not used: the lint is slow until the runtime has optimized it.
 */
const ESTIMATE_INTERVAL = 20;
/**
 * During the search, at most one worker starts for each time of this length that the search has taken,
 * in milliseconds. The lint of the files takes several times longer than the search that finds them,
 * so a search of this length finds enough work for the start-up of a worker.
 * The next worker starts only when the last one has started to claim files. The start-up takes a few milliseconds
 * in the single-executable binary and many times longer in Node.js, so this follows the cost on the platform
 */
const SEARCH_TIME_PER_WORKER = 10;
/**
 * The files are added to the shared list in groups of this number. It is a multiple of the number of the files
 * that a thread claims, so a claim never has only a part of its files before the list is complete
 */
export const SEARCH_GROUP_SIZE = CLAIM_SIZE * 4;
/**
 * A worker waits while the main thread has more bytes than this to lint, so the memory has a limit
 */
const PENDING_BYTES_LIMIT = 32 * 1024 * 1024;

/**
 * The max number of the threads, including the main thread.
 */
export const getMaxKeywordScanThreads = (): number => {
    return os.availableParallelism();
};
/**
 * The number of the workers that the lint needs, from the time that the threads have taken.
 * The workers that already run are included.
 * It does not use the number of the files: the time depends on the size of the files and the speed of the disk.
 */
export const estimateWorkerCount = ({
    elapsed,
    threads,
    claimedCount,
    restCount,
    maxThreads,
}: {
    /**
     * The time that the threads took for `claimedCount` files, in milliseconds
     */
    elapsed: number;
    /**
     * The number of the threads that claimed files in the time, including the main thread
     */
    threads: number;
    claimedCount: number;
    /**
     * The number of the files that no thread has claimed
     */
    restCount: number;
    maxThreads: number;
}): number => {
    if (claimedCount === 0) {
        return 0;
    }
    const restTime = ((elapsed * threads) / claimedCount) * restCount;
    // Each worker should have work for longer than its start-up time
    return Math.max(0, Math.min(maxThreads - 1, Math.floor(restTime / WORKER_START_COST)));
};

export type KeywordScanWorkers = {
    readonly state: SharedScanState;
    /**
     * Call it during the search each time the search has found `SEARCH_GROUP_SIZE` files, with all files until then.
     * It starts a worker if the search has taken long
     */
    addFoundFiles(filePathList: readonly string[]): void;
    /**
     * Call it once after the search with all files, before the main thread claims files
     */
    completeFiles(filePathList: readonly string[]): void;
    /**
     * What the workers found out about the file. Call it after the workers ended
     */
    scanStateOf(fileIndex: number): number;
    /**
     * Call it each time before the main thread claims files.
     * It decides once if more workers are worth it, and starts them
     */
    startWorkersIfWorth(): void;
    /**
     * The batches that the workers handed and the main thread has not taken
     */
    takeBatches(): HandedFiles[];
    /**
     * true while a worker may hand more files
     */
    isRunning(): boolean;
    /**
     * Wait until a worker hands files or ends
     */
    waitForMessage(): Promise<void>;
    /**
     * What each worker did, for the profile. A failed worker is not in it
     */
    readonly threads: {
        name: string;
        scannedCount: number;
        /**
         * When the main thread created the worker, on `performance.now()` of the main thread
         */
        createTime: number;
        /**
         * When the worker started to read files, on `performance.now()` of the main thread
         */
        startTime: number;
        duration: number;
        timer: ReturnType<ThreadStageTimer["totals"]> | undefined;
        lineTests: KeywordScanLineTests[];
        guardCounts: KeywordScanGuardCount[];
    }[];
    /**
     * Stop all workers, and wait until they stopped. Call it when the lint ends or fails,
     * because a worker that waits for the main thread keeps the process alive
     */
    terminate(): Promise<void>;
};

export const createKeywordScanWorkers = ({
    plan,
    maxThreads,
    profile,
}: {
    plan: KeywordScanPlan;
    maxThreads: number;
    profile: boolean;
}): KeywordScanWorkers => {
    const header = createSharedScanHeader();
    const state = openSharedScanState(header);
    const startedWorkers: Worker[] = [];
    const threads: KeywordScanWorkers["threads"] = [];
    let batches: HandedFiles[] = [];
    let workerCount = 0;
    let runningCount = 0;
    // The list that the workers read. It is created for the first worker, because most runs have no worker
    let fileList: SharedFileListWriter | undefined;
    let states: Uint8Array | undefined;
    let fileCount = 0;
    let isListFailed = false;
    let wake: (() => void) | undefined;
    const notify = () => {
        wake?.();
        wake = undefined;
    };
    const startWorker = (name: string, workerData: WorkerData) => {
        workerCount++;
        runningCount++;
        const createTime = performance.now();
        let ended = false;
        // A failed worker only ends: the main thread lints the files that the worker did not hand
        const end = () => {
            if (!ended) {
                ended = true;
                runningCount--;
                notify();
            }
        };
        try {
            // A bundle needs the worker as a file next to the bundle. The single-executable binary has it as an entry.
            // Without the file the worker fails to start, and the main thread lints all files
            const worker = new Worker(new URL("./keyword-scan-worker.js", import.meta.url), { workerData });
            startedWorkers.push(worker);
            worker.on("message", (message: WorkerMessage) => {
                if (message.type === "files") {
                    batches.push(message.batch);
                    notify();
                    return;
                }
                threads.push({
                    name,
                    scannedCount: message.scannedCount,
                    createTime,
                    startTime: message.startedAt - performance.timeOrigin,
                    duration: message.duration,
                    timer: message.timer,
                    lineTests: message.lineTests,
                    guardCounts: message.guardCounts,
                });
                end();
                void worker.terminate();
            });
            worker.once("error", (error) => {
                debug("keyword scan worker error: %o", error);
                end();
            });
            worker.once("exit", end);
        } catch (error) {
            debug("keyword scan worker can not start: %o", error);
            end();
        }
    };
    /**
     * Add the files that the shared list does not have yet, and tell the workers
     */
    const shareFiles = (filePathList: readonly string[], isComplete: boolean): void => {
        if (fileList === undefined) {
            return;
        }
        for (let index = fileList.count(); index < filePathList.length; index++) {
            if (!fileList.add(filePathList[index] as string)) {
                // The list is full: the main thread lints the rest by itself
                break;
            }
        }
        state.publishFiles(fileList.count(), isComplete);
    };
    /**
     * Start workers until the number of them is `count`
     */
    const startWorkersUntil = (
        count: number,
        filePathList: readonly string[],
        { limit, isComplete }: { limit: () => SharedFileListLimit; isComplete: boolean },
    ): void => {
        // The list of all known files needs less memory, so it is tried again after the search
        if (workerCount >= count || (isListFailed && !isComplete)) {
            return;
        }
        if (fileList === undefined) {
            try {
                fileList = createSharedFileList(limit());
            } catch (error) {
                debug("can not create the shared list of the files: %o", error);
                isListFailed = true;
                return;
            }
            states = new Uint8Array(fileList.shared.states);
            shareFiles(filePathList, isComplete);
        }
        const workerData: WorkerData = {
            plan,
            tables: getKeywordScanTables(plan),
            fileList: fileList.shared,
            header,
            pendingBytesLimit: PENDING_BYTES_LIMIT,
            profile,
        };
        while (workerCount < count) {
            startWorker(`worker ${workerCount + 1}`, workerData);
        }
    };
    const searchStartTime = performance.now();
    let foundFiles: readonly string[] = [];
    let isEstimated = maxThreads <= 1;
    let sampleTime = 0;
    let sampleCount = -1;
    return {
        state,
        threads,
        addFoundFiles(filePathList) {
            shareFiles(filePathList, false);
            const searchTime = performance.now() - searchStartTime;
            if (
                workerCount < maxThreads - 1 &&
                workerCount === state.readyWorkerCount() &&
                searchTime >= (workerCount + 1) * SEARCH_TIME_PER_WORKER
            ) {
                startWorkersUntil(workerCount + 1, filePathList, {
                    limit: () => MAX_FILE_LIST_LIMIT,
                    isComplete: false,
                });
            }
        },
        completeFiles(filePathList) {
            shareFiles(filePathList, true);
            foundFiles = filePathList;
            fileCount = filePathList.length;
            sampleTime = performance.now();
        },
        scanStateOf: (fileIndex) => states?.[fileIndex] ?? FileScanState.NotScanned,
        startWorkersIfWorth() {
            if (isEstimated) {
                return;
            }
            const now = performance.now();
            const elapsed = now - sampleTime;
            if (elapsed < ESTIMATE_INTERVAL) {
                return;
            }
            const claimedCount = Math.min(state.claimedCount(), fileCount);
            if (sampleCount === -1) {
                sampleTime = now;
                sampleCount = claimedCount;
                return;
            }
            isEstimated = true;
            const neededCount = estimateWorkerCount({
                elapsed,
                threads: runningCount + 1,
                claimedCount: claimedCount - sampleCount,
                restCount: fileCount - claimedCount,
                maxThreads,
            });
            debug("keyword scan workers: %d (%dms for %d files)", neededCount, elapsed, claimedCount - sampleCount);
            startWorkersUntil(neededCount, foundFiles, { limit: () => getFileListLimit(foundFiles), isComplete: true });
        },
        takeBatches() {
            const taken = batches;
            batches = [];
            return taken;
        },
        isRunning: () => runningCount > 0,
        waitForMessage() {
            if (batches.length > 0 || runningCount === 0) {
                return Promise.resolve();
            }
            return new Promise<void>((resolve) => {
                wake = resolve;
            });
        },
        async terminate() {
            // A worker that waits for the next files ends by itself, also if the search failed
            state.publishFiles(0, true);
            // terminate() of a worker that ended is a no-op
            await Promise.allSettled(startedWorkers.map((worker) => worker.terminate()));
        },
    };
};
