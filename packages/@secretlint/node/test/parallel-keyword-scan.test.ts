import assert from "node:assert";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { Worker } from "node:worker_threads";
import { getKeywordScanPlan } from "@secretlint/core";
import { getKeywordScanTables } from "@secretlint/core/keyword-scan";
import { loadPackagesFromConfigDescriptor } from "@secretlint/config-loader";
import type { SecretLintConfigDescriptor } from "@secretlint/types";
import { createEngine } from "../src/index.js";
import {
    createSharedFileList,
    createSharedScanHeader,
    FILE_PART_SIZE,
    FileScanState,
    getFileListLimit,
    MAX_BATCH_SIZE,
    type HandedFiles,
    openSharedScanState,
    scanFilesInWorker,
    type WorkerMessage,
} from "../src/keyword-scan-files.js";
import { createKeywordScanWorkers, estimateWorkerCount, SEARCH_GROUP_SIZE } from "../src/parallel-keyword-scan.js";

const configFileJSON = { rules: [{ id: "@secretlint/secretlint-rule-example" }] };
const FILE_COUNT = 200;
// More than the memory of the batches of all files, because the test does not lint the batches
const PENDING_BYTES_LIMIT = 64 * 1024 * 1024;
/**
 * Create files: every 10th file has the keyword of the example rule
 */
const createFiles = (): { dir: string; filePathList: string[]; secretIndexes: number[] } => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "secretlint-parallel-"));
    const filePathList: string[] = [];
    const secretIndexes: number[] = [];
    for (let i = 0; i < FILE_COUNT; i++) {
        const filePath = path.join(dir, `file-${i}.txt`);
        const hasSecret = i % 10 === 0;
        fs.writeFileSync(filePath, hasSecret ? `line\nTHIS IS SECRET ${i}\n` : `nothing ${i}\n`);
        filePathList.push(filePath);
        if (hasSecret) {
            secretIndexes.push(i);
        }
    }
    return { dir, filePathList, secretIndexes };
};
/**
 * Content of a binary file: it has a NUL byte and another control character, and is not valid UTF-8
 */
const createBinary = (content: string): Buffer => Buffer.concat([Buffer.from([0xff, 0, 0x01]), Buffer.from(content)]);
const loadPlan = async (configDescriptor: SecretLintConfigDescriptor = configFileJSON) => {
    const { config } = await loadPackagesFromConfigDescriptor({ configDescriptor });
    const plan = getKeywordScanPlan({ config });
    assert.ok(plan);
    return plan;
};
/**
 * What a worker gets for a complete list of files
 */
const shareFiles = (filePathList: string[]) => {
    const fileList = createSharedFileList(getFileListLimit(filePathList));
    filePathList.forEach((filePath) => assert.ok(fileList.add(filePath)));
    const header = createSharedScanHeader();
    openSharedScanState(header).publishFiles(filePathList.length, true);
    return { fileList: fileList.shared, header, states: new Uint8Array(fileList.shared.states) };
};
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const contentOf = (batch: HandedFiles, file: HandedFiles["files"][number]): string => {
    return Buffer.from(batch.bytes, file.offset, file.byteLength).toString();
};

describe("parallel keyword scan", () => {
    let files: ReturnType<typeof createFiles>;
    beforeEach(() => {
        files = createFiles();
    });
    afterEach(() => {
        fs.rmSync(files.dir, { recursive: true, force: true });
        vi.restoreAllMocks();
    });
    const scan = (
        options: { alwaysRunsRules: boolean; filePathList?: string[]; profile?: boolean },
        plan: Awaited<ReturnType<typeof loadPlan>>,
    ) => {
        const filePathList = options.filePathList ?? files.filePathList;
        const { fileList, header, states } = shareFiles(filePathList);
        const messages: WorkerMessage[] = [];
        scanFilesInWorker(
            {
                plan: { ...plan, alwaysRunsRules: options.alwaysRunsRules },
                tables: getKeywordScanTables(plan),
                fileList,
                header,
                pendingBytesLimit: Number.MAX_SAFE_INTEGER,
                profile: options.profile ?? false,
            },
            (message) => messages.push(message),
        );
        const batches = messages.flatMap((message) => (message.type === "files" ? [message.batch] : []));
        const handed = batches.flatMap((batch) => batch.files.map((file) => ({ batch, file })));
        return {
            messages,
            batches,
            handed,
            states,
            // The second Int32 value of the shared header
            pendingBytes: new Int32Array(header)[1],
        };
    };
    it("should hand only the files that have a keyword, with the bytes and the result of the scan", async () => {
        const plan = await loadPlan();
        const missingIndex = 5;
        const filePathList = files.filePathList.map((filePath, index) => {
            return index === missingIndex ? path.join(files.dir, "not-found.txt") : filePath;
        });
        const { messages, handed, states } = scan({ alwaysRunsRules: false, filePathList }, plan);
        assert.deepStrictEqual(
            handed.map(({ file }) => file.fileIndex),
            files.secretIndexes,
        );
        for (const { batch, file } of handed) {
            assert.strictEqual(contentOf(batch, file), fs.readFileSync(filePathList[file.fileIndex] as string, "utf8"));
            assert.strictEqual(file.keywordScanResult?.runsRules, true);
            assert.strictEqual(file.keywordScanResult?.planId, plan.id);
            assert.strictEqual(file.keywordScanResult?.hasKeyword, true);
        }
        states.forEach((state, index) => {
            const expected =
                index === missingIndex
                    ? FileScanState.NotScanned
                    : files.secretIndexes.includes(index)
                      ? FileScanState.Handed
                      : FileScanState.NoMessages;
            assert.strictEqual(state, expected, `state of file ${index}`);
        });
        assert.deepStrictEqual(messages.at(-1)?.type === "done" ? messages.at(-1) : undefined, {
            type: "done",
            scannedCount: FILE_COUNT - 1,
            duration: (messages.at(-1) as { duration: number }).duration,
            lineTests: [],
            guardCounts: [],
            startedAt: (messages.at(-1) as { startedAt: number }).startedAt,
            timer: undefined,
        });
    });
    it("should return the time of the stages and the bytes of the files with the profile", async () => {
        const plan = await loadPlan();
        // A file that is scanned in parts, and a file that can not be read
        const largeFilePath = path.join(files.dir, "large.txt");
        fs.writeFileSync(largeFilePath, "nothing\n".repeat(FILE_PART_SIZE / 4));
        const missingFilePath = path.join(files.dir, "not-found.txt");
        const filePathList = [...files.filePathList, missingFilePath, largeFilePath];
        const done = scan({ alwaysRunsRules: false, filePathList, profile: true }, plan).messages.at(-1);
        assert.ok(done?.type === "done" && done.timer);
        const { stages, bytes } = done.timer;
        assert.strictEqual(
            bytes,
            [...files.filePathList, largeFilePath].reduce((total, filePath) => total + fs.statSync(filePath).size, 0),
        );
        assert.strictEqual(stages.open.count, filePathList.length);
        assert.ok(stages.scan.count > FILE_COUNT);
        // The thread is always in one stage, and the stages start and end with the thread.
        // So the times are equal however slow the machine is, except for the rounding of the sum
        const total = Object.values(stages).reduce((sum, stage) => sum + stage.duration, 0);
        assert.ok(Math.abs(total - done.duration) < 0.001, `${total} should be close to ${done.duration}`);
    });
    it("should hand all files if a rule without patterns and keywords runs", async () => {
        const plan = await loadPlan();
        const { handed, states } = scan({ alwaysRunsRules: true }, plan);
        assert.strictEqual(handed.length, FILE_COUNT);
        assert.ok(states.every((state) => state === FileScanState.Handed));
        // A file without keywords has no result of the scan: the main thread knows that it has no keyword
        const withoutKeyword = handed.filter(({ file }) => file.keywordScanResult === undefined);
        assert.strictEqual(withoutKeyword.length, FILE_COUNT - files.secretIndexes.length);
    });
    it("should not hand all files for the pattern rule without patterns, as `secretlint --init` writes it", async () => {
        const { config } = await loadPackagesFromConfigDescriptor({
            configDescriptor: {
                rules: [{ id: "@secretlint/secretlint-rule-example" }, { id: "@secretlint/secretlint-rule-pattern" }],
            },
        });
        const plan = getKeywordScanPlan({ config });
        assert.ok(plan);
        assert.strictEqual(plan.alwaysRunsRules, false);
        const { handed } = scan({ alwaysRunsRules: plan.alwaysRunsRules }, plan);
        assert.deepStrictEqual(
            handed.map(({ file }) => file.fileIndex),
            files.secretIndexes,
        );
    });
    it("should not hand a binary file, and tell that it is binary", async () => {
        const plan = await loadPlan();
        const binaryFilePath = path.join(files.dir, "secret.png");
        fs.writeFileSync(binaryFilePath, createBinary("THIS IS SECRET"));
        const largeFilePath = path.join(files.dir, "large.png");
        fs.writeFileSync(largeFilePath, createBinary("THIS IS SECRET\n".repeat(FILE_PART_SIZE / 10)));
        for (const alwaysRunsRules of [false, true]) {
            const { handed, states } = scan({ alwaysRunsRules, filePathList: [binaryFilePath, largeFilePath] }, plan);
            assert.strictEqual(handed.length, 0);
            assert.deepStrictEqual([...states], [FileScanState.Binary, FileScanState.Binary]);
        }
    });
    it("should not create the memory of a batch if no file is handed", async () => {
        const plan = await loadPlan();
        const filePathList = files.filePathList.filter((_, index) => !files.secretIndexes.includes(index));
        const { batches, pendingBytes } = scan({ alwaysRunsRules: false, filePathList }, plan);
        assert.strictEqual(batches.length, 0);
        assert.strictEqual(pendingBytes, 0);
    });
    it("should leave a file for the main thread if UTF-8 can not have its path", async () => {
        const plan = await loadPlan();
        const filePathList = ["/tmp/\uD800.txt", files.filePathList[0] as string];
        const { states } = scan({ alwaysRunsRules: false, filePathList }, plan);
        assert.deepStrictEqual([...states], [FileScanState.NotScanned, FileScanState.Handed]);
    });
    it("should have the same results for UTF-16 with a byte order mark as for UTF-8, with and without workers", async () => {
        const plan = await loadPlan();
        const filler = `${"x".repeat(98)}\n`.repeat(Math.ceil((FILE_PART_SIZE * 3) / 99));
        const small = "\ufeffあ😀\r\nTHIS IS SECRET\r\n";
        const contents = [
            small,
            `${small}${filler}`,
            `\ufeff${filler}${small.slice(1)}`,
            "\ufeffnothing",
            `\ufeff${filler}`,
        ];
        const write = (name: string, encode: (content: string) => Buffer) => {
            return contents.map((content, index) => {
                const filePath = path.join(files.dir, `${name}-${index}.txt`);
                fs.writeFileSync(filePath, encode(content));
                return filePath;
            });
        };
        const utf8 = write("utf8", (content) => Buffer.from(content));
        const littleEndian = write("le", (content) => Buffer.from(content, "utf16le"));
        const bigEndian = write("be", (content) => Buffer.from(content, "utf16le").swap16());
        const { Handed, NoMessages } = FileScanState;
        for (const filePathList of [utf8, littleEndian, bigEndian]) {
            const { handed, states } = scan({ alwaysRunsRules: false, filePathList }, plan);
            assert.deepStrictEqual([...states], [Handed, Handed, Handed, NoMessages, NoMessages]);
            handed.forEach(({ batch, file }) => {
                assert.ok(contentOf(batch, file) === contents[file.fileIndex]);
            });
        }
        vi.spyOn(os, "availableParallelism").mockReturnValue(1);
        for (const formatter of ["json", "mask-result"]) {
            const engine = await createEngine({ color: false, configFileJSON, formatter });
            const execute = async (filePathList: string[]) => {
                const { results } = await engine.executeOnFiles({ filePathList });
                return results.map(({ sourceContentType, messages }) => ({ sourceContentType, messages }));
            };
            const expected = await execute(utf8);
            assert.deepStrictEqual(
                expected.map(({ messages }) => messages.length),
                [1, 1, 1, 0, 0],
            );
            assert.deepStrictEqual(await execute(littleEndian), expected);
            assert.deepStrictEqual(await execute(bigEndian), expected);
        }
    });
    describe("a large file", () => {
        const line = `${"x".repeat(98)}\n`;
        const filler = (size: number) => line.repeat(Math.ceil(size / line.length)).slice(0, size - 1) + "\n";
        const scanContent = async (
            content: string | Buffer,
            alwaysRunsRules = false,
            configDescriptor?: SecretLintConfigDescriptor,
        ) => {
            const plan = await loadPlan(configDescriptor);
            const filePath = path.join(files.dir, "large.txt");
            fs.writeFileSync(filePath, content);
            const { handed, states } = scan({ alwaysRunsRules, filePathList: [filePath] }, plan);
            const contents = handed.map(({ batch, file }) => contentOf(batch, file));
            assert.ok(contents.every((handedContent) => handedContent === content.toString()));
            return states[0];
        };
        it("should not be handed if no rule runs for it", async () => {
            assert.strictEqual(await scanContent(filler(FILE_PART_SIZE * 3)), FileScanState.NoMessages);
            assert.strictEqual(await scanContent(filler(FILE_PART_SIZE + 1)), FileScanState.NoMessages);
        });
        it("should be handed as a whole if a keyword is anywhere around the end of a part", async () => {
            const secret = "THIS IS SECRET";
            for (let offset = -secret.length - 1; offset <= 1; offset++) {
                const before = `${filler(FILE_PART_SIZE - 50)}${"y".repeat(50 + offset)}`;
                assert.strictEqual(
                    await scanContent(`${before}${secret}\n${filler(FILE_PART_SIZE)}`),
                    FileScanState.Handed,
                    `offset ${offset}`,
                );
            }
        });
        it.each([
            { name: "a keyword", keywords: ["BEGIN\nSECRET"] },
            { name: "a guard", keywords: [{ keyword: "BEGIN", after: "[A-Z\n]{7,}" }] },
        ])("should be scanned in parts if $name has a line feed", async ({ keywords }) => {
            const configDescriptor = {
                rules: [
                    {
                        id: "@secretlint/secretlint-rule-pattern",
                        options: { patterns: [{ name: "lines", patterns: ["/id: BEGIN\\nSECRET/"], keywords }] },
                    },
                ],
            } as SecretLintConfigDescriptor;
            const readSync = vi.spyOn(fs, "readSync");
            const isNotHanded = async (content: string) => {
                readSync.mockClear();
                assert.strictEqual(await scanContent(content, false, configDescriptor), FileScanState.NoMessages);
                // The file is not read into a buffer of its size
                assert.ok(readSync.mock.calls.length > 0);
                assert.ok(readSync.mock.calls.every(([, buffer]) => buffer.byteLength <= FILE_PART_SIZE));
            };
            await isNotHanded(filler(FILE_PART_SIZE * 3));
            // A part has only one whole line
            await isNotHanded(`${"y".repeat(300 * 1024)}\n`.repeat(10));
            // The start of the keyword is at the end of a part, without the rest of it
            await isNotHanded(`${filler(FILE_PART_SIZE - 50)}id: BEGIN\n${filler(FILE_PART_SIZE)}`);
            const secret = "id: BEGIN\nSECRET";
            for (let offset = -secret.length - 1; offset <= 1; offset++) {
                const before = `${filler(FILE_PART_SIZE - 50)}${"y".repeat(50 + offset)}`;
                assert.strictEqual(
                    await scanContent(`${before}${secret}\n${filler(FILE_PART_SIZE)}`, false, configDescriptor),
                    FileScanState.Handed,
                    `offset ${offset}`,
                );
            }
            // The part has one line, and the keyword goes over its end
            const longLine = "y".repeat(FILE_PART_SIZE - 10);
            await isNotHanded(`${longLine}\n${filler(FILE_PART_SIZE)}`);
            assert.strictEqual(
                await scanContent(`${longLine}${secret}\n${filler(FILE_PART_SIZE)}`, false, configDescriptor),
                FileScanState.Handed,
            );
        });
        it("should be handed if the keyword is in the last line without a line feed", async () => {
            const content = `${filler(FILE_PART_SIZE * 2)}THIS IS SECRET`;
            assert.strictEqual(await scanContent(content), FileScanState.Handed);
        });
        it("should be scanned as a whole if a line is longer than a part", async () => {
            const longLine = "x".repeat(FILE_PART_SIZE * 2);
            assert.strictEqual(await scanContent(longLine), FileScanState.NoMessages);
            assert.strictEqual(await scanContent(`${longLine}THIS IS SECRET`), FileScanState.Handed);
        });
        it("should be handed if a rule without patterns and keywords runs", async () => {
            assert.strictEqual(await scanContent(filler(FILE_PART_SIZE * 2), true), FileScanState.Handed);
        });
        it("should read a binary file as a whole only if a rule reads its content", async () => {
            const filePathList = ["large.png", "large.p12"].map((name) => {
                const filePath = path.join(files.dir, name);
                fs.writeFileSync(filePath, createBinary(filler(FILE_PART_SIZE)));
                return filePath;
            });
            const readFileSync = vi.spyOn(fs, "readFileSync");
            const engine = await createEngine({
                color: false,
                configFileJSON: { rules: [{ id: "@secretlint/secretlint-rule-gcp" }] },
                formatter: "json",
            });
            const { results } = await engine.executeOnFiles({ filePathList });
            assert.deepStrictEqual(
                results.map((result) => [result.sourceContentType, result.messages.length]),
                [
                    ["binary", 0],
                    ["binary", 0],
                ],
            );
            // The gcp rule reads the content of a ".p12" file
            const readFilePaths = readFileSync.mock.calls.map(([filePath]) => filePath);
            assert.deepStrictEqual(
                readFilePaths.filter((filePath) => filePathList.includes(filePath as string)),
                [filePathList[1]],
            );
        });
        it("should report a binary file that a rule fails to read, and lint the other files", async () => {
            const binaryFilePath = path.join(files.dir, "large.json");
            fs.writeFileSync(binaryFilePath, createBinary(filler(FILE_PART_SIZE)));
            const readFileSync = fs.readFileSync;
            vi.spyOn(fs, "readFileSync").mockImplementation(((filePath: string, ...args: []) => {
                if (filePath === binaryFilePath) {
                    // The read fails while the rule reads the content
                    throw Object.assign(new Error("EIO: i/o error, read"), { code: "EIO", syscall: "read", errno: -5 });
                }
                return readFileSync(filePath, ...args);
            }) as typeof fs.readFileSync);
            const engine = await createEngine({
                color: false,
                configFileJSON: { rules: [...configFileJSON.rules, { id: "@secretlint/secretlint-rule-gcp" }] },
                formatter: "json",
            });
            const { results } = await engine.executeOnFiles({
                filePathList: [binaryFilePath, files.filePathList[0] as string],
            });
            assert.deepStrictEqual(
                results.map((result) => result.messages.map((message) => message.messageId)),
                [["UNREADABLE_FILE"], ["EXAMPLE_MESSAGE"]],
            );
        });
        it("should have the same results on the main thread", async () => {
            const contents = {
                "none.txt": filler(FILE_PART_SIZE * 2),
                "secret.txt": `${filler(FILE_PART_SIZE)}THIS IS SECRET\n${filler(FILE_PART_SIZE)}`,
                "binary.bin": createBinary(`${filler(FILE_PART_SIZE)}THIS IS SECRET\n`),
            };
            const filePathList = Object.entries(contents).map(([name, content]) => {
                const filePath = path.join(files.dir, name);
                fs.writeFileSync(filePath, content);
                return filePath;
            });
            const execute = async (threads: number) => {
                vi.spyOn(os, "availableParallelism").mockReturnValue(threads);
                const engine = await createEngine({ color: false, configFileJSON, formatter: "json" });
                return JSON.parse((await engine.executeOnFiles({ filePathList })).output);
            };
            const serial = await execute(1);
            assert.deepStrictEqual(await execute(2), serial);
            assert.deepStrictEqual(
                serial.map((result: { sourceContentType: string; messages: { range: number[] }[] }) => [
                    result.sourceContentType,
                    result.messages.map((message) => message.range[0]),
                ]),
                [
                    ["text", []],
                    // The rule reports "SECRET" in "THIS IS SECRET"
                    ["text", [FILE_PART_SIZE + "THIS IS ".length]],
                    // The rule is for text
                    ["binary", []],
                ],
            );
        });
    });
    it("should detect the content type from the bytes", async () => {
        const plan = await loadPlan();
        // The names have no known extension
        const textFilePath = path.join(files.dir, "text-without-extension");
        const secretFilePath = path.join(files.dir, "secret-without-extension");
        fs.writeFileSync(textFilePath, "nothing\n");
        fs.writeFileSync(secretFilePath, "THIS IS SECRET\n");
        const { handed, states } = scan({ alwaysRunsRules: false, filePathList: [textFilePath, secretFilePath] }, plan);
        assert.deepStrictEqual([...states], [FileScanState.NoMessages, FileScanState.Handed]);
        assert.strictEqual(handed.length, 1);
        assert.strictEqual(handed[0]?.file.keywordScanResult?.hasKeyword, true);
    });
    it("should not hand a file that has a keyword on a line that no pattern matches", async () => {
        const { config } = await loadPackagesFromConfigDescriptor({
            configDescriptor: { rules: [{ id: "@secretlint/secretlint-rule-preset-recommend" }] },
        });
        const plan = getKeywordScanPlan({ config });
        assert.ok(plan);
        // "https://" is a keyword of the pattern of basic auth
        const urlFilePath = path.join(files.dir, "url.txt");
        const basicAuthFilePath = path.join(files.dir, "basic-auth.txt");
        fs.writeFileSync(urlFilePath, "see https://example.com/\n");
        fs.writeFileSync(basicAuthFilePath, "see https://example.com/\nhttps://user:password@example.com/\n");
        const { handed, states } = scan(
            { alwaysRunsRules: false, filePathList: [urlFilePath, basicAuthFilePath] },
            plan,
        );
        assert.deepStrictEqual([...states], [FileScanState.NoMessages, FileScanState.Handed]);
        assert.strictEqual(handed[0]?.file.keywordScanResult?.lineMatched, true);
        // If a rule runs without keywords, the file is handed with the result of the check
        const all = scan({ alwaysRunsRules: true, filePathList: [urlFilePath] }, plan);
        assert.strictEqual(all.handed[0]?.file.keywordScanResult?.runsRules, false);
        assert.strictEqual(all.handed[0]?.file.keywordScanResult?.lineMatched, false);
    });
    it("should count the memory of the handed batches as the pending bytes", async () => {
        const plan = await loadPlan();
        const { batches, handed, pendingBytes } = scan({ alwaysRunsRules: true }, plan);
        const movedBytes = batches.reduce((total, batch) => total + batch.bytes.byteLength, 0);
        const fileBytes = handed.reduce((total, { file }) => total + file.byteLength, 0);
        // The main thread subtracts the size of the memory of each batch, so the worker adds the same number
        assert.strictEqual(pendingBytes, movedBytes);
        assert.ok(movedBytes > fileBytes);
    });
    it("should divide the files of a claim into batches by their size", async () => {
        const plan = await loadPlan();
        const sizes = [300, 300, 300, 400, 3000, 10].map((kilobytes) => kilobytes * 1024);
        const filePathList = sizes.map((size, index) => {
            const filePath = path.join(files.dir, `size-${index}.txt`);
            fs.writeFileSync(filePath, String(index).repeat(size));
            return filePath;
        });
        const { batches, pendingBytes } = scan({ alwaysRunsRules: true, filePathList }, plan);
        // The fourth file does not fit in the first batch, and the file larger than a batch is alone
        assert.deepStrictEqual(
            batches.map((batch) => batch.files.map((file) => file.fileIndex)),
            [[0, 1, 2], [3], [4], [5]],
        );
        for (const batch of batches) {
            assert.ok(batch.files.length === 1 || batch.bytes.byteLength <= MAX_BATCH_SIZE);
            for (const file of batch.files) {
                assert.ok(contentOf(batch, file) === String(file.fileIndex).repeat(sizes[file.fileIndex] as number));
            }
        }
        assert.strictEqual(
            pendingBytes,
            batches.reduce((total, batch) => total + batch.bytes.byteLength, 0),
        );
    });
    it("should return the tests of lines of the worker with the profile", async () => {
        const { config } = await loadPackagesFromConfigDescriptor({
            configDescriptor: { rules: [{ id: "@secretlint/secretlint-rule-preset-recommend" }] },
        });
        const plan = getKeywordScanPlan({ config });
        assert.ok(plan);
        const urlFilePath = path.join(files.dir, "url.txt");
        fs.writeFileSync(urlFilePath, "see https://example.com/\n");
        const lineTestsOf = (profile: boolean) => {
            const done = scan({ alwaysRunsRules: false, filePathList: [urlFilePath], profile }, plan).messages.at(-1);
            return done?.type === "done" ? done.lineTests : undefined;
        };
        assert.deepStrictEqual(lineTestsOf(false), []);
        const lineTests = lineTestsOf(true);
        assert.ok(lineTests && lineTests.length > 0);
        assert.ok(lineTests.every((lineTest) => lineTest.count === 1 && lineTest.profileId.includes("#")));
    });
    it("should stop a worker that waits for the main thread", async () => {
        const plan = await loadPlan();
        const workers = createKeywordScanWorkers({
            plan,
            maxThreads: 2,
            profile: false,
        });
        workers.completeFiles(files.filePathList);
        // The worker waits while the main thread has too many bytes to lint
        workers.state.addPendingBytes(2 ** 30);
        // Take two samples of the time, as the lint does, so that a worker is worth it
        await wait(25);
        workers.startWorkersIfWorth();
        workers.state.claim();
        await wait(25);
        workers.startWorkersIfWorth();
        assert.strictEqual(workers.isRunning(), true);
        await workers.terminate();
        await wait(0);
        assert.strictEqual(workers.isRunning(), false);
        assert.deepStrictEqual(workers.takeBatches(), []);
    });
    it("should scan files in the worker thread", async () => {
        const plan = await loadPlan();
        const { fileList, header } = shareFiles(files.filePathList);
        // The test runs the source, so use the worker of the build
        const worker = new Worker(new URL("../module/keyword-scan-worker.js", import.meta.url), {
            workerData: {
                plan,
                tables: getKeywordScanTables(plan),
                fileList,
                header,
                pendingBytesLimit: PENDING_BYTES_LIMIT,
                profile: false,
            },
        });
        const fileIndexes: number[] = [];
        const done = await new Promise<WorkerMessage>((resolve, reject) => {
            worker.on("message", (message: WorkerMessage) => {
                if (message.type === "done") {
                    resolve(message);
                    return;
                }
                fileIndexes.push(...message.batch.files.map((file) => file.fileIndex));
            });
            worker.once("error", reject);
        });
        await worker.terminate();
        assert.deepStrictEqual(fileIndexes, files.secretIndexes);
        assert.strictEqual(done.type === "done" ? done.scannedCount : -1, FILE_COUNT);
    });
    it("should not start a worker for a short lint", async () => {
        const plan = await loadPlan();
        const workers = createKeywordScanWorkers({
            plan,
            maxThreads: 4,
            profile: false,
        });
        workers.completeFiles(files.filePathList);
        workers.startWorkersIfWorth();
        assert.strictEqual(workers.isRunning(), false);
        assert.deepStrictEqual(workers.takeBatches(), []);
        await workers.waitForMessage();
    });
    it("should start workers only if the rest of the files take longer than the start-up of a worker", () => {
        const estimate = (elapsed: number, claimedCount: number, restCount: number, maxThreads = 8, threads = 1) => {
            return estimateWorkerCount({ elapsed, threads, claimedCount, restCount, maxThreads });
        };
        // 20ms for 1,000 files: the rest of 1,000 files takes 20ms
        assert.strictEqual(estimate(20, 1000, 1000), 0);
        // the rest of 9,000 files takes 180ms: a worker
        assert.strictEqual(estimate(20, 1000, 9000), 1);
        // the rest takes 2s: all threads
        assert.strictEqual(estimate(20, 1000, 100000), 7);
        assert.strictEqual(estimate(20, 1000, 100000, 2), 1);
        assert.strictEqual(estimate(20, 1000, 100000, 1), 0);
        // few large files are the same as many small files
        assert.strictEqual(estimate(200, 32, 32), 2);
        assert.strictEqual(estimate(20, 0, 100), 0);
        // three threads did the work of 60ms: the rest is 180ms of work, although it takes 60ms
        assert.strictEqual(estimate(20, 1000, 3000, 8, 3), 1);
    });
    describe("files that are found while they are linted", () => {
        // The source has no "keyword-scan-worker.js", so a worker starts only in the build
        let build: typeof import("../src/parallel-keyword-scan.js") & typeof import("../src/index.js");
        beforeAll(async () => {
            build = {
                ...(await import(new URL("../module/parallel-keyword-scan.js", import.meta.url).href)),
                ...(await import(new URL("../module/index.js", import.meta.url).href)),
            };
        });
        const createWorkers = async (maxThreads = 2) => {
            return build.createKeywordScanWorkers({ plan: await loadPlan(), maxThreads, profile: false });
        };
        const collectHandedIndexes = async (workers: Awaited<ReturnType<typeof createWorkers>>) => {
            const fileIndexes: number[] = [];
            while (workers.isRunning()) {
                await workers.waitForMessage();
                for (const batch of workers.takeBatches()) {
                    fileIndexes.push(...batch.files.map((file) => file.fileIndex));
                }
            }
            return fileIndexes.sort((a, b) => a - b);
        };
        const executeWithThreads = async (filePathList: Iterable<string>, threads = 4) => {
            vi.spyOn(os, "availableParallelism").mockReturnValue(threads);
            const engine = await build.createEngine({ color: false, configFileJSON, formatter: "json" });
            return engine.executeOnFiles({ filePathList });
        };
        /**
         * Yield the files as a slow search does, so that the workers start during the search
         */
        const searchSlowly = function* (filePathList: readonly string[]) {
            for (const [index, filePath] of filePathList.entries()) {
                if (index % SEARCH_GROUP_SIZE === 0) {
                    const end = performance.now() + 15;
                    while (performance.now() < end);
                }
                yield filePath;
            }
        };
        const repeatFiles = (count: number) => {
            return Array.from({ length: count }, (_, index) => files.filePathList[index % FILE_COUNT] as string);
        };
        it("should start a worker during a long search, and hand the files that are added after the start", async () => {
            const workers = await createWorkers();
            const filePathList = files.filePathList.slice(0, SEARCH_GROUP_SIZE);
            workers.addFoundFiles(filePathList);
            assert.strictEqual(workers.isRunning(), false);
            await wait(15);
            workers.addFoundFiles(filePathList);
            assert.strictEqual(workers.isRunning(), true);
            // The worker reads the first files, and then it waits for more files
            await wait(200);
            assert.strictEqual(workers.isRunning(), true);
            workers.completeFiles(files.filePathList);
            assert.deepStrictEqual(await collectHandedIndexes(workers), files.secretIndexes);
            files.filePathList.forEach((_, index) => {
                const expected = files.secretIndexes.includes(index) ? FileScanState.Handed : FileScanState.NoMessages;
                assert.strictEqual(workers.scanStateOf(index), expected);
            });
            await workers.terminate();
        });
        it("should end a worker that waits for files if the search finds no more file", async () => {
            // Without a file after the start, the end of the search is the only news for the worker
            const workers = await createWorkers();
            const filePathList = files.filePathList.slice(0, SEARCH_GROUP_SIZE);
            await wait(15);
            workers.addFoundFiles(filePathList);
            await wait(200);
            workers.completeFiles(filePathList);
            const handed = await collectHandedIndexes(workers);
            assert.deepStrictEqual(
                handed,
                files.secretIndexes.filter((index) => index < SEARCH_GROUP_SIZE),
            );
            await workers.terminate();
        });
        it("should stop a worker that waits for files", async () => {
            const workers = await createWorkers();
            await wait(15);
            workers.addFoundFiles([]);
            assert.strictEqual(workers.isRunning(), true);
            await workers.terminate();
            await wait(0);
            assert.strictEqual(workers.isRunning(), false);
        });
        it("should have the same results in the same order as a list", async () => {
            const filePathList = repeatFiles(SEARCH_GROUP_SIZE * 20 + 7);
            const serial = await executeWithThreads(filePathList, 1);
            const parallel = await executeWithThreads(searchSlowly(filePathList));
            assert.strictEqual(parallel.results.length, filePathList.length);
            assert.deepStrictEqual(parallel.results, serial.results);
            assert.strictEqual(parallel.output, serial.output);
        });
        it("should fail with the error of the search", async () => {
            const search = function* () {
                yield* searchSlowly(repeatFiles(SEARCH_GROUP_SIZE * 5));
                throw new Error("the search failed");
            };
            await assert.rejects(executeWithThreads(search()), /the search failed/);
        });
        it("should iterate the files also for mask-result", async () => {
            const engine = await createEngine({ color: false, configFileJSON, formatter: "mask-result" });
            const { results } = await engine.executeOnFiles({ filePathList: new Set(files.filePathList) });
            assert.strictEqual(results.length, FILE_COUNT);
        });
        it("should not add a file to the shared list that has no space for it", () => {
            const limit = { fileCount: 3, pathBytes: 20 };
            const list = createSharedFileList(limit);
            assert.deepStrictEqual(
                ["/tmp/a", "/tmp/あ", "/tmp/long-name", "/b"].map((filePath) => list.add(filePath)),
                // No file is added after a file without space, because a worker finds a path by its index
                [true, true, false, false],
            );
            assert.strictEqual(list.count(), 2);
            const byCount = createSharedFileList({ fileCount: 1, pathBytes: 100 });
            assert.deepStrictEqual([byCount.add("/a"), byCount.add("/b")], [true, false]);
        });
        it("should have the paths after the shared list has grown", async () => {
            // More than the first size of the list
            const longDir = path.join(files.dir, "d".repeat(100));
            fs.mkdirSync(longDir);
            const filePath = path.join(longDir, "secret.txt");
            fs.writeFileSync(filePath, "THIS IS SECRET\n");
            const { results } = await executeWithThreads(searchSlowly(new Array(6000).fill(filePath)));
            assert.strictEqual(results.filter((result) => result.messages.length === 1).length, 6000);
        });
    });
    describe("patterns that a user writes", () => {
        const createUserConfig = (patterns: object[]) => ({
            rules: [
                { id: "@secretlint/secretlint-rule-example" },
                { id: "@secretlint/secretlint-rule-pattern", options: { patterns } },
            ],
        });
        const loadUserPlan = async (patterns: object[]) => {
            const { config } = await loadPackagesFromConfigDescriptor({ configDescriptor: createUserConfig(patterns) });
            const plan = getKeywordScanPlan({ config });
            assert.ok(plan);
            return plan;
        };
        const writeFiles = (contents: string[]) => {
            return contents.map((content, index) => {
                const filePath = path.join(files.dir, `user${index}.txt`);
                fs.writeFileSync(filePath, content);
                return filePath;
            });
        };
        const userPatterns = [
            // The match can go over a line
            { name: "multi-line", patterns: ["/password\\s*[:=]\\s*[0-9a-f]{8}/"] },
            // No keyword is in every match
            { name: "digits", patterns: ["/[0-9]{12}/"] },
            // The keyword can be on another line than the match
            { name: "with-keywords", patterns: ["/\\bv[0-9a-f]{8}\\b/"], keywords: ["vault"] },
            { name: "whole", patterns: ["/^only [a-z]+$/"], keywords: ["only"] },
        ];
        // Pairs of a content that a pattern matches, and a similar content that no pattern matches
        const contents = [
            "password:\n0123abcd\n",
            "password:\nnothing\n",
            "id 123456789012\n",
            "id 12345678901\n",
            "vault\nkey v0123abcd\n",
            "key v0123abcd\n",
            "only text",
            "only text\nand more",
        ];
        it("should hand only the files that a pattern matches", async () => {
            const plan = await loadUserPlan(userPatterns);
            const { handed } = scan(
                { alwaysRunsRules: plan.alwaysRunsRules, filePathList: writeFiles(contents) },
                plan,
            );
            assert.deepStrictEqual(
                handed.map(({ file }) => file.fileIndex),
                [0, 2, 4, 6],
            );
        });
        it("should find a match that goes over the end of a part of a large file", async () => {
            const plan = await loadUserPlan(userPatterns.slice(0, 1));
            const before = "x".repeat(FILE_PART_SIZE - 10);
            const filePathList = writeFiles([
                `${before}\npassword:\n0123abcd\n`,
                `${before.slice(0, -2)}\npassword:\n0123abcd\n`,
                `${before}\npassword:\nnothing\n`,
            ]);
            const { states } = scan({ alwaysRunsRules: plan.alwaysRunsRules, filePathList }, plan);
            assert.deepStrictEqual([...states], [FileScanState.Handed, FileScanState.Handed, FileScanState.NoMessages]);
        });
        it("should output the same results as the main thread alone", async () => {
            const filePathList = [...files.filePathList, ...writeFiles(contents)];
            const execute = async (threads: number) => {
                vi.spyOn(os, "availableParallelism").mockReturnValue(threads);
                const engine = await createEngine({
                    color: false,
                    configFileJSON: createUserConfig([
                        ...userPatterns,
                        { name: "path", filePathGlobs: ["**/user1.txt"] },
                    ]),
                    formatter: "json",
                    maskSecrets: false,
                });
                const { output } = await engine.executeOnFiles({ filePathList });
                return JSON.parse(output) as { messages: unknown[] }[];
            };
            const results = await execute(1);
            assert.deepStrictEqual(await execute(3), results);
            assert.deepStrictEqual(
                results.slice(files.filePathList.length).map((result) => result.messages.length),
                [1, 1, 1, 0, 1, 0, 1, 0],
            );
        });
    });
    it("should output the same results with any max number of threads", async () => {
        const execute = async (threads: number) => {
            vi.spyOn(os, "availableParallelism").mockReturnValue(threads);
            const engine = await createEngine({ color: false, configFileJSON, formatter: "json", maskSecrets: false });
            return engine.executeOnFiles({ filePathList: [...files.filePathList, path.join(files.dir, "none.bin")] });
        };
        fs.writeFileSync(path.join(files.dir, "none.bin"), "THIS IS SECRET");
        const serial = await execute(1);
        const parallel = await execute(3);
        assert.strictEqual(parallel.ok, false);
        assert.deepStrictEqual(JSON.parse(parallel.output), JSON.parse(serial.output));
        const withMessages = JSON.parse(parallel.output).filter((result: { messages: unknown[] }) => {
            return result.messages.length > 0;
        });
        // The rule also checks the binary file
        assert.strictEqual(withMessages.length, files.secretIndexes.length + 1);
    });
});
