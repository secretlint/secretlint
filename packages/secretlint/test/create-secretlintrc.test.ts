// LICENSE : MIT
import assert from "node:assert";
import path from "node:path";
import { writeFileSync } from "node:fs";
import fs from "node:fs/promises";
import os from "node:os";
import { vi } from "vitest";
import { runConfigCreator } from "../src/create-secretlintrc.js";
import { runSecretLint } from "../src/index.js";

/**
 *
 * Create .secretlintrc.json
 * - yarn test -g "create-secretlintrc"
 *
 * File Overview
 *
 * - tmpConfigDir
 *   - A temporal directory with "secretlint-config"
 *   - Create .secretlintrc.json on the directory
 * - packageFilePath
 *   - A path of package.json to use of this test
 *   - When using this package.json, copy it to tmpConfigDir
 * - expectedConfigFilePath
 *   - A path of .secretlintrc.json to create by this test
 */
describe("create-secretlintrc", () => {
    let tmpConfigDir: string;

    beforeEach(async () => {
        tmpConfigDir = await fs.mkdtemp(path.join(os.tmpdir(), "secretlint-config"));
        const packageFilePath = new URL(path.join("fixtures", "package.json"), import.meta.url);
        await fs.copyFile(packageFilePath, path.join(tmpConfigDir + "/package.json"));
    });

    afterEach(async () => {
        await fs.rm(tmpConfigDir, { recursive: true });
    });

    describe("when package.json has @secretlint/* packages", () => {
        it("Run secretlint --init", async () => {
            const actual = await runConfigCreator({ cwd: tmpConfigDir });
            if (actual.stdout === null) {
                assert.fail("stdout is unexpected null.");
            }
            assert.match(actual.stdout, /Create .*\.secretlintrc\.json/);
            assert.strictEqual(actual.stderr, null);
        });
        for (const devDependencies of [
            { "@secretlint/secretlint-rule-aws": "1.0.0" },
            {
                "@secretlint/secretlint-rule-preset-canary": "1.0.0",
                "@secretlint/secretlint-rule-preset-recommend": "1.0.0",
            },
        ]) {
            it(`lints with the written config when package.json has ${Object.keys(devDependencies).join(", ")}`, async () => {
                await fs.writeFile(path.join(tmpConfigDir, "package.json"), JSON.stringify({ devDependencies }));
                await runConfigCreator({ cwd: tmpConfigDir });
                const content = ["AWS_SECRET_ACCESS_KEY", "wJalrXUtnFEMI/K7MDENG/bPxRfiCYSECRETSKEY"].join(" = ");
                const actual = await runSecretLint({
                    cliOptions: { cwd: tmpConfigDir, stdinContent: content, stdinFileName: "secret.txt" },
                    engineOptions: { cwd: tmpConfigDir, formatter: "json", color: false },
                });
                assert.strictEqual(actual.exitStatus, 1);
                assert.match(actual.stdout ?? "", /@secretlint\/secretlint-rule-aws/);
            });
        }
        it("writes the recommended preset and the secretlint rule packages in package.json to .secretlintrc.json", async () => {
            await fs.writeFile(
                path.join(tmpConfigDir, "package.json"),
                JSON.stringify({
                    dependencies: { "secretlint-rule-a": "1.0.0", other: "1.0.0" },
                    devDependencies: { "@scope/secretlint-rule-b": "1.0.0" },
                }),
            );
            await runConfigCreator({ cwd: tmpConfigDir });
            const config = JSON.parse(await fs.readFile(path.join(tmpConfigDir, ".secretlintrc.json"), "utf-8"));
            assert.deepStrictEqual(config, {
                rules: [
                    { id: "@secretlint/secretlint-rule-preset-recommend" },
                    { id: "secretlint-rule-a" },
                    { id: "@scope/secretlint-rule-b" },
                ],
            });
        });
    });

    describe("when package.json is not found", () => {
        it("should throw an error, and not create .secretlintrc.json", async () => {
            await fs.rm(path.join(tmpConfigDir, "package.json"));
            await assert.rejects(runConfigCreator({ cwd: tmpConfigDir }), /ENOENT/);
            await assert.rejects(fs.access(path.join(tmpConfigDir, ".secretlintrc.json")));
        });
    });

    describe("when package.json is invalid JSON", () => {
        it("should throw an error", async () => {
            await fs.writeFile(path.join(tmpConfigDir, "package.json"), "{ invalid");
            await assert.rejects(runConfigCreator({ cwd: tmpConfigDir }), SyntaxError);
        });
    });

    describe("when .secretlintrc.json is already existed", () => {
        it("should be an error", async () => {
            const actual = await runConfigCreator({ cwd: tmpConfigDir });
            assert.strictEqual(actual.exitStatus, 0);
            if (actual.stdout === null) {
                assert.fail("stdout is unexpected null.");
            }
            assert.match(actual.stdout, /Create .*\.secretlintrc\.json/);
            assert.strictEqual(actual.stderr, null);
            // try to re-create
            const reActual = await runConfigCreator({ cwd: tmpConfigDir });
            assert.strictEqual(reActual.exitStatus, 1);
            assert.strictEqual(reActual.stdout, null);
            if (reActual.stderr === null) {
                assert.fail("stderr is unexpected null.");
            }
            assert.strictEqual(reActual.stderr.toString(), "Error: secretlint config file is already existed.");
        });
        it("should not overwrite a file that is created after the check", async () => {
            const configFilePath = path.join(tmpConfigDir, ".secretlintrc.json");
            const saved = `{ "rules": [] }`;
            vi.doMock("@secretlint/config-creator", () => ({
                createConfig: () => {
                    writeFileSync(configFilePath, saved);
                    return { rules: [] };
                },
            }));
            try {
                const actual = await runConfigCreator({ cwd: tmpConfigDir });
                assert.strictEqual(actual.exitStatus, 1);
                assert.strictEqual(actual.stderr?.message, "secretlint config file is already existed.");
                assert.strictEqual(await fs.readFile(configFilePath, "utf-8"), saved);
            } finally {
                vi.doUnmock("@secretlint/config-creator");
            }
        });
    });
});
