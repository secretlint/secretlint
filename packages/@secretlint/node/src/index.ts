import { getKeywordScanPlan, lintSource } from "@secretlint/core";
import {
    createKeywordScanner,
    type KeywordScanGuardCount,
    type KeywordScanLineTests,
    type KeywordScanner,
    type KeywordScanResult,
} from "@secretlint/core/keyword-scan";
import { loadConfig, loadPackagesFromConfigDescriptor, type SecretLintConfigMessage } from "@secretlint/config-loader";
import {
    createFileSourceReader,
    createLazyRawSource,
    createRawSource,
    createRawSourceFromBytes,
} from "@secretlint/source-creator";
import { loadFormatter } from "@secretlint/formatter";
import type {
    SecretLintConfigDescriptor,
    SecretLintCoreConfig,
    SecretLintCoreResult,
    SecretLintRawSource,
    SecretLintRuleLocaleTag,
} from "@secretlint/types";
import path from "node:path";
import { secretLintProfiler } from "@secretlint/profiler";
import debug0 from "debug";
import {
    CLAIM_SIZE,
    type ClaimedFile,
    createClaimedFileReader,
    createThreadStageTimer,
    FileScanState,
    type HandedFiles,
} from "./keyword-scan-files.js";
import { createKeywordScanWorkers, getMaxKeywordScanThreads, SEARCH_GROUP_SIZE } from "./parallel-keyword-scan.js";

export { applyMask } from "@secretlint/core";

const debug = debug0("@secretlint/node");
export type SecretLintEngineOptionsBase = {
    /**
     * If cwd is not defined, cwd(current working dir) is current working dir.
     */
    cwd?: string;
    /**
     * If color is false, disable ANSI-color of the output.
     * Default: true
     */
    color?: boolean;
    /**
     * Specify formatter name for output
     */
    formatter: string;
    /**
     * If terminalLink is true, some formatter will output that includes clickable click
     * Support Terminal: https://gist.github.com/egmontkob/eb114294efbcd5adb1944c9f3cb5feda
     * Default: false
     */
    terminalLink?: boolean;

    /**
     * locale for rule message
     */
    locale?: SecretLintRuleLocaleTag;

    /**
     * If maskSecrets is true, mask secret values with "***".
     * If you want to hide actual secret values, set true
     * https://github.com/secretlint/secretlint/issues/176
     * Default: true
     */
    maskSecrets?: boolean;

    /**
     * If profile is true, enable the profiler of `@secretlint/profiler`.
     * If profile is false, disable the profiler.
     * You can get the result via `secretLintProfiler.getStats()` of `@secretlint/profiler`.
     * Profiling costs performance, so enable it only when you need the profiling result.
     * If profile is not defined, the engine does not change the state of the profiler.
     * Default: undefined (the profiler is disabled by default)
     */
    profile?: boolean;
};
export type SecretLintEngineOptionsConfigFilePath = SecretLintEngineOptionsBase & {
    /**
     * The path of the config file. It names exactly one file, resolved from cwd.
     * If configFilePath is not defined, search config file from cwd(current working dir) up to the root,
     * and use the recommend preset when no config is found.
     */
    configFilePath?: string;
};
export type SecretLintEngineOptionsConfigFileJSON = SecretLintEngineOptionsBase & {
    /**
     * configFileJSON is a json object
     * that is used instead of configFilePath.
     */
    configFileJSON: SecretLintConfigDescriptor;
};

export type SecretLintEngineOptions = SecretLintEngineOptionsConfigFilePath | SecretLintEngineOptionsConfigFileJSON;

const isConfigFileJSON = (v: any): v is SecretLintEngineOptionsConfigFileJSON => {
    return "configFileJSON" in v && v.configFileJSON !== undefined;
};
/**
 * The result of `executeOnFiles()` and `executeOnContent()`
 */
export type SecretLintEngineResult = {
    /**
     * false if a message has the severity "error"
     */
    ok: boolean;
    /**
     * The output of the formatter
     */
    output: string;
    /**
     * The lint results of the files in the order of `filePathList`, or the lint result of the content.
     * The messages about the config file are only in `output`, because the config is not linted.
     */
    results: SecretLintCoreResult[];
};
type LintedFile = {
    result: SecretLintCoreResult;
    /**
     * The content of the file for the formatter.
     * It is `undefined` if the formatter does not get the content of the file.
     */
    content: string | undefined;
};
/**
 * Return the code of an error of the file system, such as "ENOENT" and "EACCES".
 * It returns `undefined` for other errors.
 */
const getSystemErrorCode = (error: unknown): string | undefined => {
    if (!(error instanceof Error)) {
        return undefined;
    }
    const { code, syscall } = error as NodeJS.ErrnoException;
    return syscall !== undefined ? code : undefined;
};

/**
 * Report a file that can not be read as an error of the file, like lint results.
 * The file may have secrets, so the lint does not succeed without checking it.
 */
const createUnreadableFileResult = ({ filePath, code }: { filePath: string; code: string }): SecretLintCoreResult => {
    // Node.js replaces the bytes of a file name that are not valid UTF-8 with U+FFFD, and the file of that path is not found
    const hint =
        code === "ENOENT" && filePath.includes("\uFFFD")
            ? " The file name may have bytes that are not valid UTF-8."
            : "";
    return {
        filePath,
        sourceContentType: "unknown",
        messages: [
            {
                type: "message",
                // documented in the secretlint package README
                ruleId: "secretlint",
                messageId: "UNREADABLE_FILE",
                message: `Can not read the file (${code}). The file is not checked.${hint}`,
                docsUrl:
                    "https://github.com/secretlint/secretlint/blob/HEAD/packages/secretlint/README.md#UNREADABLE_FILE",
                range: [0, 0],
                loc: {
                    start: { line: 1, column: 0 },
                    end: { line: 1, column: 0 },
                },
                severity: "error",
            },
        ],
    };
};

/**
 * Return the result for a file whose read failed with the error.
 * One file that can not be read does not stop the lint of the other files.
 * An error that is not of the file system is thrown again.
 */
const createReadErrorResult = (filePath: string, error: unknown): SecretLintCoreResult => {
    const code = getSystemErrorCode(error);
    if (code === undefined) {
        throw error;
    }
    debug("can not read file: %s: %O", filePath, error);
    return createUnreadableFileResult({ filePath, code });
};

/**
 * Create a function that reads and lints a file.
 *
 * The files are read into one buffer, and the buffer has a file only until the next file is read.
 * So the returned function lints a file at a time: wait for the result before linting the next file.
 * Each `executeOnFiles()` call creates its own function, so concurrent calls do not share the buffer.
 *
 * The result does not have the content of the file, and a formatter gets the content via `getSource()`.
 * Most files have no message, and their bytes are never decoded.
 * So the function returns the content only for the text files that have messages.
 * "mask-result" formatter outputs the content of all files, so it reads all files as strings.
 *
 * A file that can not be read has a result with an error message.
 * With "mask-result" the function throws instead, because the output would not have the content of the file.
 */
const createFileLinter = ({ config, options }: { config: SecretLintCoreConfig; options: SecretLintEngineOptions }) => {
    const readFileSource = createFileSourceReader();
    const lintOptions = { ...options, config };
    return async (filePath: string): Promise<LintedFile> => {
        if (options.formatter === "mask-result") {
            // The source has its own buffer, and it has the bytes for the rules that check binary content
            const readStartTime = secretLintProfiler.isEnabled ? secretLintProfiler.now() : 0;
            const source = await createRawSource(filePath);
            if (secretLintProfiler.isEnabled) {
                secretLintProfiler.count("@node>bytes", undefined, source.contentBytes?.length ?? 0);
                secretLintProfiler.record("@node>read-file", undefined, readStartTime);
            }
            const result = await lintSource({ source, options: lintOptions });
            return { result, content: source.contentType === "text" ? source.content : undefined };
        }
        // Read and start the lint in the same turn: `lintSource()` scans the bytes at the start of the call
        const readStartTime = secretLintProfiler.isEnabled ? secretLintProfiler.now() : 0;
        let source: SecretLintRawSource;
        try {
            source = readFileSource(filePath);
        } catch (error) {
            return { result: createReadErrorResult(filePath, error), content: undefined };
        }
        if (secretLintProfiler.isEnabled) {
            secretLintProfiler.count("@node>bytes", undefined, source.contentBytes?.length ?? 0);
            secretLintProfiler.record("@node>read-file", undefined, readStartTime);
        }
        const result = await lintSource({ source, options: lintOptions });
        // The buffer still has the file here, because the next file is not read yet
        const hasContent = source.contentType === "text" && result.messages.length > 0;
        return { result, content: hasContent ? source.content : undefined };
    };
};

/**
 * Report config problems as messages for the config file, like lint results.
 */
const createConfigResult = ({
    configFilePath,
    messages,
}: {
    configFilePath: string;
    messages: SecretLintConfigMessage[];
}): SecretLintCoreResult => {
    return {
        filePath: configFilePath,
        sourceContentType: "text",
        messages: messages.map((message) => {
            return {
                type: "message",
                // config messages are documented in the secretlint package README
                ruleId: "secretlint",
                messageId: message.messageId,
                message: message.message,
                docsUrl: message.docsUrl,
                range: [0, 0],
                loc: {
                    start: { line: 1, column: 0 },
                    end: { line: 1, column: 0 },
                },
                severity: message.severity,
            };
        }),
    };
};
/**
 * Only "error" severity messages fail the lint.
 * "warning" and "info" messages are reported, but do not change the exit status.
 */
const hasErrorMessage = (result: SecretLintCoreResult): boolean => {
    return result.messages.some((message) => message.severity === "error");
};
const executeOnContent = async ({
    content,
    filePath,
    config,
    configResults,
    options,
}: {
    content: string;
    filePath: string;
    config: SecretLintCoreConfig;
    configResults: SecretLintCoreResult[];
    options: SecretLintEngineOptions;
}): Promise<SecretLintEngineResult> => {
    debug("executeOnContent content: %s", `${content.slice(0, 24)}...`);
    debug("executeOnContent filePath: %s", filePath);
    const result = await lintSource({
        source: {
            filePath: filePath,
            content: content,
            ext: path.extname(filePath),
            contentType: "text",
        },
        options: {
            ...options,
            config,
        },
    });
    debug("executeOnContent result: %o", result);
    secretLintProfiler.mark({
        type: "@node>format::start",
    });
    const formatter = await loadFormatter({
        color: options.color ?? true,
        formatterName: options.formatter,
        terminalLink: options.terminalLink ?? false,
        maskSecrets: options.maskSecrets ?? true,
        getSource: (sourceFilePath) => (sourceFilePath === filePath ? content : undefined),
    });
    const output = formatter.format([...configResults, result]);
    secretLintProfiler.mark({
        type: "@node>format::end",
    });
    return {
        ok: !hasErrorMessage(result),
        output: output,
        results: [result],
    };
};

/**
 * Lint the files, and return the results in the order of the files with the contents for the formatter.
 *
 * The main thread lints files one at a time as before. If the lint takes long, worker threads join:
 * they read files and scan them for the keywords of the rules, and hand a file to the main thread
 * only if a rule may run for it. The rules run only on the main thread.
 */
const lintFiles = async ({
    filePathList: files,
    config,
    options,
}: {
    filePathList: Iterable<string>;
    config: SecretLintCoreConfig;
    options: SecretLintEngineOptions;
}): Promise<{ results: SecretLintCoreResult[]; contents: Map<string, string> }> => {
    // The contents for the formatter: `filePath` of the result to the content
    const contents = new Map<string, string>();
    const lintFile = createFileLinter({ config, options });
    const lintOptions = { ...options, config };
    // The files are found while they are iterated, so `lintWithWorkers()` starts workers during the iteration
    const filePathList: string[] = [];
    const results: (SecretLintCoreResult | undefined)[] = [];
    // "mask-result" needs the content of all files as strings.
    // The keyword scan is for text, so it needs a plan of keywords
    const plan =
        options.formatter === "mask-result"
            ? undefined
            : getKeywordScanPlan({ config, locale: options.locale, contentType: "text" });
    if (plan === undefined) {
        // Find all files first: an error of the search stops the lint before a rule runs
        for (const filePath of files) {
            filePathList.push(filePath);
        }
        for (const [fileIndex, filePath] of filePathList.entries()) {
            debug("executeOnFiles file: %s", filePath);
            const { result, content } = await lintFile(filePath);
            debug("executeOnFiles result: %o", result);
            results[fileIndex] = result;
            if (content !== undefined) {
                contents.set(result.filePath, content);
            }
        }
        return { results: results as SecretLintCoreResult[], contents };
    }
    // The main thread reads the files that it claims in the same way as the workers
    let mainKeywordScanner: KeywordScanner | undefined;
    const getMainKeywordScanner = (): KeywordScanner => {
        mainKeywordScanner ??= createKeywordScanner(plan, { profile: secretLintProfiler.isEnabled });
        return mainKeywordScanner;
    };
    const mainTimer = secretLintProfiler.isEnabled ? createThreadStageTimer() : undefined;
    const readClaimedFile = createClaimedFileReader({
        plan,
        getScanner: getMainKeywordScanner,
        timer: mainTimer,
    });
    const createNoMessagesResult = (filePath: string): SecretLintCoreResult => {
        // No rule runs for the file. It is the same result as `lintSource()` returns for it
        return { filePath, sourceContentType: "text", messages: [] };
    };
    /**
     * Lint a file that is known to be binary. The file is read only if a rule reads its content
     */
    const lintBinaryFile = async (filePath: string): Promise<SecretLintCoreResult> => {
        const readErrors: unknown[] = [];
        const source = createLazyRawSource(filePath, "binary", (error) => readErrors.push(error));
        const result = await lintSource({ source, options: lintOptions });
        // If the read failed, the rules got an empty content. Report the file, whatever the rules did
        return readErrors.length > 0 ? createReadErrorResult(filePath, readErrors[0]) : result;
    };
    /**
     * Read and lint a file that the main thread claimed
     */
    const lintClaimedFile = async (fileIndex: number): Promise<SecretLintCoreResult> => {
        const filePath = filePathList[fileIndex] as string;
        debug("executeOnFiles file: %s", filePath);
        let content: ClaimedFile;
        try {
            content = readClaimedFile(filePath);
        } catch (error) {
            return createReadErrorResult(filePath, error);
        }
        if (content === "no-messages") {
            return createNoMessagesResult(filePath);
        }
        if (content === "binary") {
            return lintBinaryFile(filePath);
        }
        // Scan in the same way as the workers. Most files end here, without the work of `lintSource()` for each file
        mainTimer?.enter("scan");
        const keywordScanResult = getMainKeywordScanner().scan(content, { isWhole: true });
        mainTimer?.enter("other");
        if (!keywordScanResult.runsRules && !plan.alwaysRunsRules) {
            return createNoMessagesResult(filePath);
        }
        // Start the lint in the same turn as the read: the next read reuses the memory of the content
        const source = createRawSourceFromBytes(filePath, content, "text");
        const result = await lintSource({ source, options: lintOptions, keywordScanResult });
        if (result.messages.length > 0) {
            contents.set(result.filePath, source.content);
        }
        return result;
    };
    const addScanCounts = (counts: { lineTests: KeywordScanLineTests[]; guardCounts: KeywordScanGuardCount[] }) => {
        // The tests of lines that the scan did in place of `lintSource()`
        for (const lineTest of counts.lineTests) {
            secretLintProfiler.addTotal("@core>pattern-line-test", lineTest.profileId, lineTest);
        }
        // The places of the keywords with a guard that the scan found
        for (const guardCount of counts.guardCounts) {
            secretLintProfiler.count("@core>keyword-guard", guardCount.id, guardCount.found);
            secretLintProfiler.count("@core>keyword-guard-met", guardCount.id, guardCount.met);
        }
    };
    /**
     * The time of the lines that the scan checked. The timer of a thread has it in the stage "scan"
     */
    const lineCheckOf = (lineTests: KeywordScanLineTests[]): { count: number; duration: number } => {
        return lineTests.reduce(
            (total, { count, duration }) => ({ count: total.count + count, duration: total.duration + duration }),
            { count: 0, duration: 0 },
        );
    };
    /**
     * Add what the main thread did to read the files. `lintSource()` records the rest of the lint by itself
     */
    const addMainThreadStages = () => {
        if (mainTimer === undefined) {
            return;
        }
        const { stages, bytes } = mainTimer.totals();
        const lineTests = mainKeywordScanner?.lineTests() ?? [];
        const lineCheck = lineCheckOf(lineTests);
        secretLintProfiler.addTotal("@node>open-file", undefined, stages.open);
        secretLintProfiler.addTotal("@node>read-file", undefined, stages.read);
        secretLintProfiler.addTotal("@core>keyword-scan", undefined, {
            count: stages.scan.count,
            duration: Math.max(0, stages.scan.duration - lineCheck.duration),
        });
        secretLintProfiler.addTotal("@core>line-check", undefined, lineCheck);
        secretLintProfiler.count("@node>bytes", undefined, bytes);
        addScanCounts({ lineTests, guardCounts: mainKeywordScanner?.takeGuardCounts() ?? [] });
    };
    const addWorkerStages = (thread: (typeof workers.threads)[number]) => {
        secretLintProfiler.addTotal("@node>thread-start", thread.name, {
            count: 1,
            duration: Math.max(0, thread.startTime - thread.createTime),
            startTime: thread.createTime,
        });
        secretLintProfiler.addTotal("@node>keyword-scan-thread", thread.name, {
            count: thread.scannedCount,
            duration: thread.duration,
            startTime: thread.startTime,
        });
        addScanCounts(thread);
        if (thread.timer === undefined) {
            return;
        }
        const { stages, bytes } = thread.timer;
        const lineCheck = lineCheckOf(thread.lineTests);
        const totals = {
            "open-file": stages.open,
            "read-file": stages.read,
            "keyword-scan": {
                count: stages.scan.count,
                duration: Math.max(0, stages.scan.duration - lineCheck.duration),
            },
            "line-check": lineCheck,
            wait: stages.wait,
            "wait-file": stages["wait-file"],
        };
        for (const [stage, total] of Object.entries(totals)) {
            secretLintProfiler.addTotal("@node>thread-stage", `${thread.name}>${stage}`, total);
        }
        secretLintProfiler.count("@node>bytes", undefined, bytes);
    };
    const workers = createKeywordScanWorkers({
        plan,
        maxThreads: getMaxKeywordScanThreads(),
        profile: secretLintProfiler.isEnabled,
    });
    const lintWithWorkers = async () => {
        const state = workers.state;
        for (const filePath of files) {
            filePathList.push(filePath);
            if (filePathList.length % SEARCH_GROUP_SIZE === 0) {
                workers.addFoundFiles(filePathList);
            }
        }
        workers.completeFiles(filePathList);
        // The result of the keyword scan for a text file that has no keyword
        const noKeyword: KeywordScanResult = {
            planId: plan.id,
            found: new Uint8Array(plan.keywords.length),
            hasKeyword: false,
            lineMatched: false,
            runsRules: false,
        };
        // Lint the files that the workers read. The bytes are from the worker, so the file is not read again
        const lintBatch = async (batch: HandedFiles) => {
            for (const file of batch.files) {
                const filePath = filePathList[file.fileIndex] as string;
                const source = createRawSourceFromBytes(
                    filePath,
                    new Uint8Array(batch.bytes, file.offset, file.byteLength),
                    "text",
                );
                const keywordScanResult = file.keywordScanResult ?? noKeyword;
                const result = await lintSource({ source, options: lintOptions, keywordScanResult });
                results[file.fileIndex] = result;
                if (result.messages.length > 0) {
                    contents.set(result.filePath, source.content);
                }
            }
            const byteLength = batch.bytes.byteLength;
            // Free the memory now. The garbage collector would free it later, while the workers hand more
            batch.bytes.transfer(0);
            state.addPendingBytes(-byteLength);
        };
        const lintHandedFiles = async () => {
            for (const batch of workers.takeBatches()) {
                await lintBatch(batch);
            }
        };
        let mainCount = 0;
        const mainStartTime = performance.now();
        while (true) {
            workers.startWorkersIfWorth();
            if (workers.isRunning()) {
                // Let the messages of the workers arrive, and lint the handed files first: they hold memory
                await new Promise<void>((resolve) => setImmediate(resolve));
                await lintHandedFiles();
                if (workers.isRunning() && state.hasPendingBytes()) {
                    // The workers handed more files in the meantime. If the main thread claims files now, it reads and
                    // scans them by itself while the workers wait for it
                    continue;
                }
            }
            const start = state.claim();
            if (start >= filePathList.length) {
                break;
            }
            const end = Math.min(start + CLAIM_SIZE, filePathList.length);
            for (let fileIndex = start; fileIndex < end; fileIndex++) {
                results[fileIndex] = await lintClaimedFile(fileIndex);
                mainCount++;
            }
        }
        const mainDuration = performance.now() - mainStartTime;
        for (let waitCount = 1; workers.isRunning(); waitCount++) {
            const waitStartTime = secretLintProfiler.now();
            await workers.waitForMessage();
            secretLintProfiler.record("@node>wait-workers", String(waitCount), waitStartTime);
            await lintHandedFiles();
        }
        await lintHandedFiles();
        for (let fileIndex = 0; fileIndex < filePathList.length; fileIndex++) {
            if (results[fileIndex] !== undefined) {
                continue;
            }
            const filePath = filePathList[fileIndex] as string;
            const scanState = workers.scanStateOf(fileIndex);
            if (scanState === FileScanState.NoMessages) {
                results[fileIndex] = createNoMessagesResult(filePath);
                continue;
            }
            if (scanState === FileScanState.Binary) {
                results[fileIndex] = await lintBinaryFile(filePath);
                continue;
            }
            // A worker could not read the file, or failed before it handed the file
            results[fileIndex] = await lintClaimedFile(fileIndex);
            mainCount++;
        }
        if (secretLintProfiler.isEnabled && workers.threads.length > 0) {
            secretLintProfiler.addTotal("@node>keyword-scan-thread", "main", {
                count: mainCount,
                duration: mainDuration,
                startTime: mainStartTime,
            });
            workers.threads.forEach(addWorkerStages);
        }
    };
    try {
        await lintWithWorkers();
    } finally {
        // After a failure too: the profile has what was done until the failure
        addMainThreadStages();
        // A worker that waits for the main thread would keep the process alive after a failure
        await workers.terminate();
    }
    return { results: results as SecretLintCoreResult[], contents };
};

const executeOnFiles = async ({
    filePathList,
    config,
    configResults,
    options,
}: {
    filePathList: Iterable<string>;
    config: SecretLintCoreConfig;
    configResults: SecretLintCoreResult[];
    options: SecretLintEngineOptions;
}): Promise<SecretLintEngineResult> => {
    const { results, contents } = await lintFiles({ filePathList, config, options });
    // Count after the lint: if the lint fails, the profile does not count the files that were not linted
    secretLintProfiler.count("@node>files", undefined, results.length);
    debug("executeOnFiles result counts: %s", results.length);
    secretLintProfiler.mark({
        type: "@node>format::start",
    });
    const formatter = await loadFormatter({
        color: options.color ?? true,
        formatterName: options.formatter,
        terminalLink: options.terminalLink ?? false,
        maskSecrets: options.maskSecrets ?? true,
        getSource: (filePath) => contents.get(filePath),
    });
    const output = formatter.format([...configResults, ...results]);
    secretLintProfiler.mark({
        type: "@node>format::end",
    });
    const hasErrorAtLeastOne = results.some((result) => {
        return hasErrorMessage(result);
    });
    return {
        ok: !hasErrorAtLeastOne,
        output: output,
        results,
    };
};

/**
 * Create SecretLint Engine and return the instance.
 * The engine load config file(.secretlintrc) automatically
 * @param engineOptions
 */
export const createEngine = async (engineOptions: SecretLintEngineOptions) => {
    const options: SecretLintEngineOptions = {
        ...engineOptions,
        // mask secret values by default
        maskSecrets: engineOptions.maskSecrets ?? true,
    };
    // The profiler is a shared instance, so change the state only when `profile` is specified explicitly
    if (options.profile !== undefined) {
        secretLintProfiler.setEnabled(options.profile);
    }
    secretLintProfiler.mark({
        type: "@node>load-config::start",
    });
    const loadedResult = await (async () => {
        if (isConfigFileJSON(options)) {
            debug("Load ConfigFileJSON: %s", options.configFileJSON);
            const result = await loadPackagesFromConfigDescriptor({
                configDescriptor: options.configFileJSON,
            });
            // config JSON has no file path to report messages for
            return { ...result, configFilePath: undefined };
        }
        const loadConfigResult = await loadConfig({
            cwd: options.cwd,
            configFilePath: options.configFilePath,
        });
        if (loadConfigResult.isDefault) {
            debug("No config is found. Use the default config: %O", loadConfigResult.configDescriptor);
        } else {
            debug("Loaded ConfigFilePath: %s", loadConfigResult.configFilePath);
        }
        return loadConfigResult;
    })();
    secretLintProfiler.mark({
        type: "@node>load-config::end",
    });
    if (!loadedResult.ok) {
        throw new Error("Fail to load secretlint config");
    }
    debug("Config: %O", loadedResult.config);
    // mask-result outputs the content of the linted file, so config results can not be mixed into it
    const configResults =
        loadedResult.configFilePath !== undefined &&
        loadedResult.messages.length > 0 &&
        options.formatter !== "mask-result"
            ? [
                  createConfigResult({
                      configFilePath: loadedResult.configFilePath,
                      messages: loadedResult.messages,
                  }),
              ]
            : [];
    return {
        /**
         * Lint a content and return the formatted results
         * @param content
         * @param filePath
         */
        executeOnContent: ({ content, filePath }: { content: string; filePath: string }) => {
            debug("executeOnContent content: %s", content);
            debug("executeOnContent filePath: %s", filePath);
            secretLintProfiler.mark({
                type: "@node>execute::start",
            });
            return executeOnContent({
                content,
                filePath,
                config: loadedResult.config,
                configResults,
                options: options,
            }).finally(() => {
                secretLintProfiler.mark({
                    type: "@node>execute::end",
                });
            });
        },
        /**
         * Lint files and return the formatted results
         * @param filePathList the files in the order of the results. It is iterated once.
         * If it finds the files while it is iterated, such as a generator, the lint starts before all files are found.
         * If the iteration throws, the lint fails with the error
         */
        executeOnFiles: ({ filePathList }: { filePathList: Iterable<string> }) => {
            secretLintProfiler.mark({
                type: "@node>execute::start",
            });
            return executeOnFiles({
                filePathList,
                config: loadedResult.config,
                configResults,
                options: options,
            }).finally(() => {
                secretLintProfiler.mark({
                    type: "@node>execute::end",
                });
            });
        },
    };
};
