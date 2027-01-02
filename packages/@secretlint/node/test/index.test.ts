import { applyMask, createEngine } from "../src/index.js";
import { secretLintProfiler } from "@secretlint/profiler";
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
    it("should show the lines of the given content with pretty-error formatter on executeOnContent", async () => {
        const engine = await createEngine({
            color: false,
            cwd: path.join(__dirname, "fixtures/valid-config"),
            formatter: "pretty-error",
        });
        const content = fs.readFileSync(path.join(__dirname, "fixtures/SECRET.txt"), "utf-8");
        // The file of this path exists and has another content
        const existingFilePath = path.join(__dirname, "index.test.ts");
        const result = await engine.executeOnContent({ content: `1st line\n${content}`, filePath: existingFilePath });
        assert.ok(result.output.includes("    1. 1st line\n    2. "), result.output);
    });
    it("should mask the secrets in the lines of pretty-error formatter unless maskSecrets is false", async () => {
        const secretFilePath = path.join(__dirname, "fixtures/SECRET.txt");
        const secretLine = fs.readFileSync(secretFilePath, "utf-8").split(/\r?\n/)[0];
        const format = async (maskSecrets?: boolean) => {
            const engine = await createEngine({
                color: false,
                cwd: path.join(__dirname, "fixtures/valid-config"),
                formatter: "pretty-error",
                maskSecrets,
            });
            return (await engine.executeOnFiles({ filePathList: [secretFilePath] })).output;
        };
        const maskedOutput = await format();
        assert.match(maskedOutput, / {4}1\. .*\*{3}/);
        assert.ok(!maskedOutput.includes(secretLine), maskedOutput);
        assert.ok((await format(false)).includes(`    1. ${secretLine}\n`));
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
    it("should mask the whole value in a content with a byte order mark with mask-result formatter", async () => {
        const engine = await createEngine({
            color: false,
            configFileJSON: { rules: [{ id: "@secretlint/secretlint-rule-preset-recommend" }] },
            formatter: "mask-result",
        });
        const mask = async (content: string) => {
            return (await engine.executeOnContent({ content, filePath: "input.txt" })).output;
        };
        const content = "https://user:passw0rdabc@example.com/ end\n";
        const masked = await mask(content);
        assert.notStrictEqual(masked, content);
        assert.strictEqual(await mask(`\ufeff${content}`), `\ufeff${masked}`);
    });
    it("should return the lint results in the order of the files, without the secrets", async () => {
        const dir = fs.mkdtempSync(path.join(os.tmpdir(), "secretlint-node-test-"));
        try {
            const secretFilePath = path.join(dir, "secret.txt");
            const content = "https://user:passw0rdabc@example.com/\n";
            fs.writeFileSync(secretFilePath, content);
            const cleanFilePath = path.join(__dirname, "fixtures/valid-config/.secretlintrc.json");
            const engine = await createEngine({
                color: false,
                configFileJSON: { rules: [{ id: "@secretlint/secretlint-rule-preset-recommend" }] },
                formatter: "stylish",
            });
            const { results } = await engine.executeOnFiles({ filePathList: [cleanFilePath, secretFilePath] });
            assert.deepStrictEqual(
                results.map((result) => [result.filePath, result.messages.length]),
                [
                    [cleanFilePath, 0],
                    [secretFilePath, 1],
                ],
            );
            assert.ok(!JSON.stringify(results).includes("passw0rdabc"));
            // The results have what is needed to mask the file
            const masked = applyMask(Buffer.from(content), results[1]?.messages ?? []);
            assert.ok(!Buffer.from(masked).includes("passw0rdabc"));
            const contentResult = await engine.executeOnContent({ content, filePath: secretFilePath });
            assert.deepStrictEqual(contentResult.results, [results[1]]);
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
    it("should count the bytes of the files with any formatter and without keywords", async () => {
        const filePath = path.join(import.meta.dirname, "index.test.ts");
        const bytesOf = async (formatter: string, ruleId: string) => {
            secretLintProfiler.setEnabled(false);
            const engine = await createEngine({
                formatter,
                configFileJSON: { rules: [{ id: ruleId }] },
                profile: true,
            });
            await engine.executeOnFiles({ filePathList: [filePath] });
            return secretLintProfiler.getStats().find((stat) => stat.type === "@node>bytes")?.count;
        };
        const size = fs.statSync(filePath).size;
        assert.strictEqual(await bytesOf("json", "@secretlint/secretlint-rule-example"), size);
        assert.strictEqual(await bytesOf("mask-result", "@secretlint/secretlint-rule-example"), size);
        assert.strictEqual(await bytesOf("json", "@secretlint/secretlint-rule-no-dotenv"), size);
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
