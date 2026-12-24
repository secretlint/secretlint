import { createEngine } from "../src/index.js";
import { secretLintProfiler } from "@secretlint/profiler";
import { toFileSystemPath } from "@secretlint/walker";
import fs from "node:fs";
import assert from "node:assert";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// A formatter that outputs the content of the sources via `getSource()`
const sourceFormatterPath = path.join(__dirname, "fixtures/formatter/source-formatter.mjs");
const normalizeFilePath = (content: string): string => {
    return content.replace(__dirname, "[TEST_DIR]").replace(/\\/g, "/");
};
describe("createEngine", () => {
    it("should throw rejected promise if the config file is not found", async () => {
        return assert.rejects(
            createEngine({
                color: false,
                configFilePath: "/not/found/config",
                formatter: "stylish",
            }),
            /secretlint config file is not found/,
        );
    });
    it("should use the recommend preset when no config is found", async () => {
        // os.tmpdir() and its parents have no .secretlintrc
        const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "secretlint-node-"));
        try {
            const secretFilePath = path.join(tmpDir, "token.txt");
            // a GitHub token that is not real: it has only a valid format and checksum
            fs.writeFileSync(secretFilePath, "token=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");
            const engine = await createEngine({
                color: false,
                cwd: tmpDir,
                formatter: "json",
            });
            const result = await engine.executeOnFiles({ filePathList: [secretFilePath] });
            assert.strictEqual(result.ok, false);
            const [fileResult] = JSON.parse(result.output);
            assert.strictEqual(fileResult.messages[0].ruleParentId, "@secretlint/secretlint-rule-preset-recommend");
        } finally {
            fs.rmSync(tmpDir, { recursive: true, force: true });
        }
    });
    it("should create an Engine and execute on files", async () => {
        const engine = await createEngine({
            color: false,
            cwd: path.join(__dirname, "fixtures/valid-config"),
            formatter: "stylish",
            maskSecrets: false,
        });
        const result = await engine.executeOnFiles({ filePathList: [path.join(__dirname, "fixtures/SECRET.txt")] });
        assert.strictEqual(result.ok, false);
        const normalizedOutput = normalizeFilePath(result.output);
        assert.strictEqual(
            normalizedOutput,
            `
[TEST_DIR]/fixtures/SECRET.txt
  1:8  error  [EXAMPLE_MESSAGE] found secret: SECRET  @secretlint/secretlint-rule-example

✖ 1 problem (1 error, 0 warnings, 0 infos)
`,
        );
    });
    it("should not output the content of the files with json formatter", async () => {
        const engine = await createEngine({
            color: false,
            cwd: path.join(__dirname, "fixtures/valid-config"),
            formatter: "json",
            maskSecrets: false,
        });
        const secretFilePath = path.join(__dirname, "fixtures/SECRET.txt");
        const cleanFilePath = path.join(__dirname, "fixtures/valid-config/.secretlintrc.json");
        const result = await engine.executeOnFiles({ filePathList: [secretFilePath, cleanFilePath] });
        const results: { messages: unknown[] }[] = JSON.parse(result.output);
        assert.deepStrictEqual(
            results.map((fileResult) => [fileResult.messages.length, Object.keys(fileResult).sort()]),
            [
                [1, ["filePath", "messages", "sourceContentType"]],
                [0, ["filePath", "messages", "sourceContentType"]],
            ],
        );
    });
    it("should pass getSource to the formatter, and it returns the content of the files that have messages", async () => {
        const engine = await createEngine({
            color: false,
            cwd: path.join(__dirname, "fixtures/valid-config"),
            formatter: sourceFormatterPath,
            maskSecrets: false,
        });
        const secretFilePath = path.join(__dirname, "fixtures/SECRET.txt");
        const cleanFilePath = path.join(__dirname, "fixtures/valid-config/.secretlintrc.json");
        const result = await engine.executeOnFiles({ filePathList: [secretFilePath, cleanFilePath] });
        assert.deepStrictEqual(JSON.parse(result.output), [
            { filePath: secretFilePath, messageCount: 1, source: fs.readFileSync(secretFilePath, "utf-8") },
            // the content of the file without messages is not decoded
            { filePath: cleanFilePath, messageCount: 0, source: null },
        ]);
    });
    it("should pass getSource to the formatter on executeOnContent", async () => {
        const engine = await createEngine({
            color: false,
            cwd: path.join(__dirname, "fixtures/valid-config"),
            formatter: sourceFormatterPath,
            maskSecrets: false,
        });
        const result = await engine.executeOnContent({ content: "no secret", filePath: "/path/to/stdin.txt" });
        assert.deepStrictEqual(JSON.parse(result.output), [
            { filePath: "/path/to/stdin.txt", messageCount: 0, source: "no secret" },
        ]);
    });
    it("should lint files in concurrent executeOnFiles calls", async () => {
        const engine = await createEngine({
            color: false,
            cwd: path.join(__dirname, "fixtures/valid-config"),
            formatter: sourceFormatterPath,
            maskSecrets: false,
        });
        const secretFilePath = path.join(__dirname, "fixtures/SECRET.txt");
        const cleanFilePath = path.join(__dirname, "fixtures/valid-config/.secretlintrc.json");
        // The calls do not share the buffer of the file reader
        const outputs = await Promise.all(
            [[secretFilePath, cleanFilePath], [cleanFilePath, secretFilePath], [secretFilePath]].map(
                async (filePathList) => {
                    const result = await engine.executeOnFiles({ filePathList });
                    const results: { messageCount: number; source: string | null }[] = JSON.parse(result.output);
                    return results.map((fileResult) => [fileResult.messageCount, fileResult.source]);
                },
            ),
        );
        const secretContent = fs.readFileSync(secretFilePath, "utf-8");
        assert.deepStrictEqual(outputs, [
            [
                [1, secretContent],
                [0, null],
            ],
            [
                [0, null],
                [1, secretContent],
            ],
            [[1, secretContent]],
        ]);
    });
    describe("when a file can not be read", () => {
        const secretFilePath = path.join(__dirname, "fixtures/SECRET.txt");
        const missingFilePath = path.join(__dirname, "fixtures/valid-config/not-\uFFFD-found.txt");
        const createTestEngine = (formatter: string) => {
            return createEngine({ color: false, cwd: path.join(__dirname, "fixtures/valid-config"), formatter });
        };
        it("should report the file as an error and lint the other files", async () => {
            const engine = await createTestEngine("json");
            const only = await engine.executeOnFiles({ filePathList: [secretFilePath] });
            const result = await engine.executeOnFiles({ filePathList: [missingFilePath, secretFilePath] });
            const [missingResult, secretResult] = JSON.parse(result.output);
            assert.strictEqual(result.ok, false);
            assert.strictEqual(missingResult.filePath, missingFilePath);
            assert.strictEqual(missingResult.messages.length, 1);
            assert.strictEqual(missingResult.messages[0].messageId, "UNREADABLE_FILE");
            assert.strictEqual(missingResult.messages[0].severity, "error");
            assert.match(missingResult.messages[0].message, /ENOENT.*not valid UTF-8/);
            assert.deepStrictEqual(secretResult, JSON.parse(only.output)[0]);
        });
        it("should fail if no other file has a message", async () => {
            const engine = await createTestEngine("json");
            const result = await engine.executeOnFiles({ filePathList: [path.join(__dirname, "not-found.txt")] });
            assert.strictEqual(result.ok, false);
            assert.doesNotMatch(result.output, /UTF-8/);
        });
        it("should throw with mask-result formatter", async () => {
            const engine = await createTestEngine("mask-result");
            await assert.rejects(engine.executeOnFiles({ filePathList: [secretFilePath, missingFilePath] }), /ENOENT/);
        });
    });
    // The file systems of macOS and Windows do not have a name that is not valid UTF-8
    describe.skipIf(process.platform !== "linux")("when a file name is not valid UTF-8", () => {
        const secretContent = fs.readFileSync(path.join(__dirname, "fixtures/SECRET.txt"), "utf-8");
        // The bytes E8 and E9 as the walker has them in a path
        const names = ["caf\udce8.txt", "caf\udce9.txt"];
        let filePathList: string[];
        let dir: string;
        beforeAll(() => {
            dir = fs.mkdtempSync(path.join(os.tmpdir(), "secretlint-node-"));
            filePathList = names.map((name) => path.join(dir, name));
            filePathList.forEach((filePath, index) => {
                fs.writeFileSync(toFileSystemPath(filePath), `${"\n".repeat(index)}${secretContent}`);
            });
        });
        afterAll(() => {
            fs.rmSync(dir, { recursive: true, force: true });
        });
        const run = async (formatter: string) => {
            const cwd = path.join(__dirname, "fixtures/valid-config");
            const engine = await createEngine({ color: false, cwd, formatter });
            return engine.executeOnFiles({ filePathList });
        };
        it("should lint the file and show its name", async () => {
            const results = JSON.parse((await run("json")).output);
            assert.deepStrictEqual(
                results.map((result: { filePath: string }) => result.filePath),
                [path.join(dir, "caf\\xE8.txt"), path.join(dir, "caf\\xE9.txt")],
            );
            for (const result of results) {
                assert.strictEqual(result.messages.length, 1);
                assert.notStrictEqual(result.messages[0].messageId, "UNREADABLE_FILE");
            }
        });
        it("should give the content of each file to the formatter", async () => {
            const sources = JSON.parse((await run(sourceFormatterPath)).output);
            assert.deepStrictEqual(
                sources.map((result: { source: string }) => result.source),
                [secretContent, `\n${secretContent}`],
            );
            assert.ok((await run("pretty-error")).output.includes(secretContent.split("\n")[0] as string));
            assert.strictEqual(
                (await run("mask-result")).output.split("\n").length,
                2 * secretContent.split("\n").length,
            );
        });
    });
    it("should output the content of the files without messages with mask-result formatter", async () => {
        const engine = await createEngine({
            color: false,
            cwd: path.join(__dirname, "fixtures/valid-config"),
            formatter: "mask-result",
        });
        const secretFilePath = path.join(__dirname, "fixtures/SECRET.txt");
        const cleanFilePath = path.join(__dirname, "fixtures/valid-config/.secretlintrc.json");
        const cleanResult = await engine.executeOnFiles({ filePathList: [cleanFilePath] });
        assert.strictEqual(cleanResult.ok, true);
        assert.strictEqual(cleanResult.output, fs.readFileSync(cleanFilePath, "utf-8"));
        const secretResult = await engine.executeOnFiles({ filePathList: [secretFilePath] });
        assert.strictEqual(secretResult.ok, false);
        assert.strictEqual(secretResult.output, fs.readFileSync(secretFilePath, "utf-8").replace("SECRET", "******"));
    });
    it("should output nothing for an empty file with mask-result formatter", async () => {
        const dir = fs.mkdtempSync(path.join(os.tmpdir(), "secretlint-node-test-"));
        try {
            const emptyFilePath = path.join(dir, "empty.txt");
            fs.writeFileSync(emptyFilePath, "");
            const engine = await createEngine({
                color: false,
                cwd: path.join(__dirname, "fixtures/valid-config"),
                formatter: "mask-result",
            });
            const cleanFilePath = path.join(__dirname, "fixtures/valid-config/.secretlintrc.json");
            const result = await engine.executeOnFiles({ filePathList: [emptyFilePath, cleanFilePath] });
            assert.strictEqual(result.ok, true);
            assert.strictEqual(result.output, fs.readFileSync(cleanFilePath, "utf-8"));
        } finally {
            fs.rmSync(dir, { recursive: true, force: true });
        }
    });
    it("should throw for a binary file with mask-result formatter", async () => {
        const dir = fs.mkdtempSync(path.join(os.tmpdir(), "secretlint-node-test-"));
        try {
            const binaryFilePath = path.join(dir, "binary.png");
            fs.writeFileSync(binaryFilePath, Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x00, 0x01, 0xff, 0xfe]));
            const engine = await createEngine({
                color: false,
                cwd: path.join(__dirname, "fixtures/valid-config"),
                formatter: "mask-result",
            });
            const cleanFilePath = path.join(__dirname, "fixtures/valid-config/.secretlintrc.json");
            await assert.rejects(
                engine.executeOnFiles({ filePathList: [cleanFilePath, binaryFilePath] }),
                /Binary file is not supported/,
            );
        } finally {
            fs.rmSync(dir, { recursive: true, force: true });
        }
    });
    it("should create an Engine and execute on a content", async () => {
        const engine = await createEngine({
            color: false,
            cwd: path.join(__dirname, "fixtures/valid-config"),
            formatter: "stylish",
            maskSecrets: false,
        });
        const filePath = path.join(__dirname, "fixtures/SECRET.txt");
        const content = fs.readFileSync(filePath, "utf-8");
        const result = await engine.executeOnContent({
            content,
            filePath,
        });
        assert.strictEqual(result.ok, false);
        const normalizedOutput = normalizeFilePath(result.output);
        assert.strictEqual(
            normalizedOutput,
            `
[TEST_DIR]/fixtures/SECRET.txt
  1:8  error  [EXAMPLE_MESSAGE] found secret: SECRET  @secretlint/secretlint-rule-example

✖ 1 problem (1 error, 0 warnings, 0 infos)
`,
        );
    });
    it("should hide secret values when enable maskSecrets", async () => {
        const engine = await createEngine({
            color: false,
            cwd: path.join(__dirname, "fixtures/valid-config"),
            formatter: "stylish",
            maskSecrets: true,
        });
        const filePath = path.join(__dirname, "fixtures/SECRET.txt");
        const content = fs.readFileSync(filePath, "utf-8");
        const result = await engine.executeOnContent({
            content,
            filePath,
        });
        assert.strictEqual(result.ok, false);
        const normalizedOutput = normalizeFilePath(result.output);
        assert.strictEqual(
            normalizedOutput,
            `
[TEST_DIR]/fixtures/SECRET.txt
  1:8  error  [EXAMPLE_MESSAGE] found secret: ******  @secretlint/secretlint-rule-example

✖ 1 problem (1 error, 0 warnings, 0 infos)
`,
        );
    });
    it("should hide secret values by default", async () => {
        const engine = await createEngine({
            color: false,
            cwd: path.join(__dirname, "fixtures/valid-config"),
            formatter: "stylish",
        });
        const result = await engine.executeOnFiles({ filePathList: [path.join(__dirname, "fixtures/SECRET.txt")] });
        assert.strictEqual(result.ok, false);
        const normalizedOutput = normalizeFilePath(result.output);
        assert.strictEqual(
            normalizedOutput,
            `
[TEST_DIR]/fixtures/SECRET.txt
  1:8  error  [EXAMPLE_MESSAGE] found secret: ******  @secretlint/secretlint-rule-example

✖ 1 problem (1 error, 0 warnings, 0 infos)
`,
        );
    });
});

describe("createEngine profile option", () => {
    const options = {
        color: false,
        cwd: path.join(__dirname, "fixtures/valid-config"),
        formatter: "stylish",
    };
    afterEach(() => {
        // reset the shared profiler state for other tests
        secretLintProfiler.setEnabled(false);
    });
    it("should not enable the profiler by default", async () => {
        const engine = await createEngine(options);
        await engine.executeOnFiles({ filePathList: [path.join(__dirname, "fixtures/SECRET.txt")] });
        assert.strictEqual(secretLintProfiler.isEnabled, false);
        assert.deepStrictEqual(secretLintProfiler.getStats(), []);
    });
    it("should enable the profiler and collect measures if profile is true", async () => {
        const engine = await createEngine({ ...options, profile: true });
        await engine.executeOnFiles({ filePathList: [path.join(__dirname, "fixtures/SECRET.txt")] });
        assert.strictEqual(secretLintProfiler.isEnabled, true);
        const types = secretLintProfiler.getStats().map((stat) => stat.type);
        ["@node>execute", "@node>read-file", "@core>lint", "@core>keyword-scan"].forEach((type) => {
            assert.ok(types.includes(type as (typeof types)[number]), `should have ${type}: ${types.join(", ")}`);
        });
    });
    it("should disable the profiler if profile is false", async () => {
        secretLintProfiler.setEnabled(true);
        await createEngine({ ...options, profile: false });
        assert.strictEqual(secretLintProfiler.isEnabled, false);
    });
    it("should keep the profiler state if profile is not defined", async () => {
        secretLintProfiler.setEnabled(true);
        await createEngine(options);
        assert.strictEqual(secretLintProfiler.isEnabled, true);
    });
});
