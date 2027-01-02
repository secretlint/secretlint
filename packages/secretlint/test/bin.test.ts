import assert from "node:assert";
import { spawn } from "node:child_process";
import { once } from "node:events";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { text } from "node:stream/consumers";
import { fileURLToPath } from "node:url";

const packageDirectory = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const binPath = path.join(packageDirectory, "bin", "secretlint.js");

const runBin = async (args: string[], cwd: string = packageDirectory) => {
    const child = spawn(process.execPath, [binPath, ...args], {
        cwd,
        stdio: ["ignore", "pipe", "pipe"],
    });
    const [[exitCode], stdout, stderr] = await Promise.all([
        once(child, "close"),
        text(child.stdout),
        text(child.stderr),
    ]);
    return { exitCode, stdout, stderr };
};

describe("secretlint bin", () => {
    it("outputs the version of the package", async () => {
        const pkg = JSON.parse(fs.readFileSync(path.join(packageDirectory, "package.json"), "utf-8"));
        const { exitCode, stdout, stderr } = await runBin(["--version"]);
        assert.strictEqual(exitCode, 0, stderr);
        assert.strictEqual(stdout, `${pkg.version}\n`);
    });
    it("lints a file with a built-in preset", async () => {
        const secretlintrcJSON = JSON.stringify({
            rules: [{ id: "@secretlint/secretlint-rule-preset-recommend" }],
        });
        const { exitCode, stdout, stderr } = await runBin([
            `--secretlintrcJSON=${secretlintrcJSON}`,
            "test/fixtures/package.json",
        ]);
        assert.strictEqual(exitCode, 0, stderr);
        assert.strictEqual(stdout, "");
    });
    it("loads a rule and a formatter that are not built in", async () => {
        const temporaryDirectory = fs.mkdtempSync(path.join(os.tmpdir(), "secretlint-bin-"));
        try {
            const formatterFilePath = path.join(temporaryDirectory, "formatter.mjs");
            fs.writeFileSync(
                formatterFilePath,
                "export default (results) => results.flatMap((result) => result.messages.map((message) => message.ruleId)).join();",
            );
            const targetFilePath = path.join(temporaryDirectory, "input.txt");
            fs.writeFileSync(targetFilePath, "SECRET");
            const secretlintrcJSON = JSON.stringify({
                rules: [{ id: "@secretlint/secretlint-rule-example" }],
            });
            const { exitCode, stdout, stderr } = await runBin([
                `--secretlintrcJSON=${secretlintrcJSON}`,
                `--format=${formatterFilePath}`,
                targetFilePath,
            ]);
            assert.strictEqual(exitCode, 1, stderr);
            assert.strictEqual(stdout, "@secretlint/secretlint-rule-example\n");
        } finally {
            fs.rmSync(temporaryDirectory, { recursive: true, force: true });
        }
    });
    it("does not truncate large output piped to another process", async () => {
        const input = `SECRET\n${"a".repeat(2 * 1024 * 1024)}`;
        const secretlintrcJSON = JSON.stringify({
            rules: [
                {
                    id: "@secretlint/secretlint-rule-example",
                },
            ],
        });
        const child = spawn(
            process.execPath,
            [binPath, "--stdinFileName=input.txt", "--format=mask-result", `--secretlintrcJSON=${secretlintrcJSON}`],
            {
                cwd: packageDirectory,
                stdio: "pipe",
            },
        );
        const closePromise = once(child, "close");
        const stdoutPromise = text(child.stdout);
        const stderrPromise = text(child.stderr);
        child.stdin.end(input);

        const [[exitCode, signal], stdout, stderr] = await Promise.all([closePromise, stdoutPromise, stderrPromise]);

        assert.strictEqual(signal, null);
        assert.strictEqual(exitCode, 1, stderr);
        assert.ok(Buffer.byteLength(stdout) > 1024 * 1024, "stdout should contain more than 1 MiB");
        // mask-result outputs the whole content, and the secret is masked
        assert.strictEqual(stdout, `${input.replace("SECRET", "******")}\n`);
    });
    it("masks a .zsh_history in place, and keeps the bytes that are not valid UTF-8", async () => {
        const temporaryDirectory = fs.mkdtempSync(path.join(os.tmpdir(), "secretlint-bin-mask-"));
        try {
            // zsh saves "日" as these bytes: it writes some bytes as 0x83 and the byte ^ 0x20
            const encoded = Buffer.from([0xe6, 0x83, 0xb7, 0xa5]);
            const history = (secret: string) =>
                Buffer.concat([
                    Buffer.from("echo "),
                    encoded,
                    Buffer.from(`; curl https://user:${secret}@example.com/ # `),
                    encoded,
                    Buffer.from("\n"),
                ]);
            const filePath = path.join(temporaryDirectory, ".zsh_history");
            fs.writeFileSync(filePath, history("passw0rdabc"));
            const { exitCode, stderr } = await runBin(
                [".zsh_history", "--format=mask-result", "--output=.zsh_history"],
                temporaryDirectory,
            );
            assert.strictEqual(exitCode, 0, stderr);
            const masked = fs.readFileSync(filePath);
            assert.strictEqual(masked.length, history("passw0rdabc").length);
            assert.ok(!masked.includes("passw0rdabc"));
            assert.deepStrictEqual(masked.subarray(0, 9), history("").subarray(0, 9));
            assert.deepStrictEqual(
                masked.subarray(-8),
                Buffer.concat([Buffer.from(" # "), encoded, Buffer.from("\n")]),
            );
        } finally {
            fs.rmSync(temporaryDirectory, { recursive: true, force: true });
        }
    });
    it("does not replace the file of --output with another file that its name selects as a glob", async () => {
        const temporaryDirectory = fs.mkdtempSync(path.join(os.tmpdir(), "secretlint-bin-mask-glob-"));
        try {
            fs.mkdirSync(path.join(temporaryDirectory, "notes"));
            const filePath = path.join(temporaryDirectory, "notes", "[id].txt");
            const content = "curl https://user:passw0rdabc@example.com/\n";
            fs.writeFileSync(filePath, content);
            fs.writeFileSync(path.join(temporaryDirectory, "notes", "i.txt"), "another file\n");
            const args = ["notes/[id].txt", "--format=mask-result", "--output=notes/[id].txt"];
            // `notes/[id].txt` is a glob pattern, and it selects `notes/i.txt` only
            const { exitCode, stderr } = await runBin(args, temporaryDirectory);
            assert.strictEqual(exitCode, 2);
            assert.match(stderr, /--no-glob/);
            assert.strictEqual(fs.readFileSync(filePath, "utf-8"), content);
            // --output is a path from the directory of the process, also with --cwd
            const withCwd = await runBin(
                ["--cwd=notes", "[id].txt", "--format=mask-result", "--output=notes/[id].txt"],
                temporaryDirectory,
            );
            assert.strictEqual(withCwd.exitCode, 2);
            assert.match(withCwd.stderr, /--no-glob/);
            assert.strictEqual(fs.readFileSync(filePath, "utf-8"), content);
            // with --no-glob the argument is the path
            const noGlob = await runBin(["--no-glob", ...args], temporaryDirectory);
            assert.strictEqual(noGlob.exitCode, 0, noGlob.stderr);
            const masked = fs.readFileSync(filePath, "utf-8");
            assert.strictEqual(masked.length, content.length);
            assert.ok(!masked.includes("passw0rdabc"));
            assert.ok(masked.startsWith("curl "));
        } finally {
            fs.rmSync(temporaryDirectory, { recursive: true, force: true });
        }
    });
    it("finds a secret in a Shift_JIS file, and masks only the secret", async () => {
        const temporaryDirectory = fs.mkdtempSync(path.join(os.tmpdir(), "secretlint-bin-sjis-"));
        try {
            // "設定" and "ア" in Shift_JIS. The second byte of "ア" is the same as "A" in ASCII
            const settei = Buffer.from([0x90, 0xdd, 0x92, 0xe8]);
            const a = Buffer.from([0x83, 0x41]);
            const secret = "https://user:passw0rdabc@example.com";
            const createContent = (value: string) =>
                Buffer.concat([settei, Buffer.from(` ${value}/ `), a, Buffer.from("\n"), settei]);
            // The content type does not depend on the extension
            for (const fileName of ["LICENSE", "memo.txt"]) {
                fs.writeFileSync(path.join(temporaryDirectory, fileName), createContent(secret));
                const lint = await runBin([fileName, "--format=json"], temporaryDirectory);
                assert.strictEqual(lint.exitCode, 1, lint.stderr);
                const [result] = JSON.parse(lint.stdout);
                assert.strictEqual(result.sourceContentType, "text");
                assert.deepStrictEqual(
                    result.messages.map((message: { ruleId: string }) => message.ruleId),
                    ["@secretlint/secretlint-rule-basicauth"],
                );
                const mask = await runBin(
                    [fileName, "--format=mask-result", `--output=${fileName}`],
                    temporaryDirectory,
                );
                assert.strictEqual(mask.exitCode, 0, mask.stderr);
                assert.deepStrictEqual(
                    fs.readFileSync(path.join(temporaryDirectory, fileName)),
                    createContent("*".repeat(secret.length)),
                );
            }
        } finally {
            fs.rmSync(temporaryDirectory, { recursive: true, force: true });
        }
    });
    it("finds a secret in a UTF-16 file with a byte order mark, and masks it in UTF-16", async () => {
        const temporaryDirectory = fs.mkdtempSync(path.join(os.tmpdir(), "secretlint-bin-utf16-"));
        try {
            const secret = "https://user:passw0rdabc@example.com";
            const createText = (value: string) => `\ufeff# 設定\r\nURL="${value}/"\r\n`;
            const createContent = (value: string) => Buffer.from(createText(value), "utf16le");
            const filePath = path.join(temporaryDirectory, ".env");
            fs.writeFileSync(filePath, createContent(secret));
            const lint = await runBin([".env", "--format=json"], temporaryDirectory);
            assert.strictEqual(lint.exitCode, 1, lint.stderr);
            const [result] = JSON.parse(lint.stdout);
            assert.strictEqual(result.sourceContentType, "text");
            assert.strictEqual(result.messages.length, 1);
            assert.deepStrictEqual(result.messages[0].loc.start, { line: 2, column: 5 });
            const stdoutMask = await runBin([".env", "--format=mask-result"], temporaryDirectory);
            // `text()` of runBin drops the byte order mark
            assert.ok(stdoutMask.stdout.startsWith(createText("*".repeat(secret.length)).slice(1)));
            const mask = await runBin([".env", "--format=mask-result", "--output=.env"], temporaryDirectory);
            assert.strictEqual(mask.exitCode, 0, mask.stderr);
            assert.deepStrictEqual(fs.readFileSync(filePath), createContent("*".repeat(secret.length)));
        } finally {
            fs.rmSync(temporaryDirectory, { recursive: true, force: true });
        }
    });
    describe("without a configuration", () => {
        // os.tmpdir() and its parents have no .secretlintrc
        let temporaryDirectory: string;
        beforeEach(() => {
            temporaryDirectory = fs.mkdtempSync(path.join(os.tmpdir(), "secretlint-bin-no-config-"));
        });
        afterEach(() => {
            fs.rmSync(temporaryDirectory, { recursive: true, force: true });
        });
        it("lints with the recommend preset", async () => {
            // a GitHub token that is not real: it has only a valid format and checksum
            fs.writeFileSync(
                path.join(temporaryDirectory, "token.txt"),
                "token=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",
            );
            const { exitCode, stdout, stderr } = await runBin(["--format=json", "token.txt"], temporaryDirectory);
            assert.strictEqual(exitCode, 1, stderr);
            const results = JSON.parse(stdout);
            assert.strictEqual(results[0].messages[0].ruleId, "@secretlint/secretlint-rule-github");
            assert.strictEqual(results[0].messages[0].ruleParentId, "@secretlint/secretlint-rule-preset-recommend");
            assert.strictEqual(stderr, "");
        });
        it("succeeds when no secret is found", async () => {
            fs.writeFileSync(path.join(temporaryDirectory, "input.txt"), "no secret");
            const { exitCode, stdout, stderr } = await runBin(["input.txt"], temporaryDirectory);
            assert.strictEqual(exitCode, 0, stderr);
            assert.strictEqual(stdout, "");
            assert.strictEqual(stderr, "");
        });
        it("fails when the file of --secretlintrc is not found", async () => {
            fs.writeFileSync(path.join(temporaryDirectory, "input.txt"), "no secret");
            const { exitCode, stderr } = await runBin(["--secretlintrc=missing.json", "input.txt"], temporaryDirectory);
            assert.strictEqual(exitCode, 2);
            assert.match(stderr, /secretlint config file is not found: .*missing\.json/);
        });
    });
});
