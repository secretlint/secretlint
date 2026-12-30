import { clearHooks, registerResolveHook } from "@secretlint/resolver";
import assert from "node:assert";
import fs from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { loadConfig } from "../src/index.js";
import { SecretLintModuleResolver } from "../src/SecretLintModuleResolver.js";

const HOOK_ONLY_PACKAGE_NAME = "@secretlint/secretlint-rule-hook-only-for-test";
describe("SecretLintModuleResolver", () => {
    beforeEach(() => {
        // Simulate the standalone binary hooks, which match the package name exactly
        registerResolveHook((moduleName) => {
            if (moduleName === HOOK_ONLY_PACKAGE_NAME) {
                return {
                    url: moduleName,
                };
            }
            return undefined;
        });
    });
    afterEach(() => {
        clearHooks();
    });
    // https://github.com/secretlint/secretlint/issues/1707
    it("should pass scoped package name to resolver as is when baseDirectory is not specified", () => {
        const resolver = new SecretLintModuleResolver({});
        assert.strictEqual(resolver.resolveRulePackageName(HOOK_ONLY_PACKAGE_NAME), HOOK_ONLY_PACKAGE_NAME);
    });
    it("should accept a path inside a package", () => {
        registerResolveHook((moduleName) => (moduleName === "package/rules/a.js" ? { url: moduleName } : undefined));
        const resolver = new SecretLintModuleResolver({});
        assert.strictEqual(resolver.resolveRulePackageName("package/rules/a.js"), "package/rules/a.js");
    });
    it.each([
        "/repo/rule.js",
        "C:\\repo\\rule.js",
        "C:/repo/rule.js",
        "C:rule.js",
        "\\\\server\\share\\rule.js",
        "file:///repo/rule.js",
        ".",
        "./rule.js",
        ".\\rule.js",
        "../rule.js",
        "name/../../rule.js",
        "name\\..\\..\\rule.js",
        "@scope/../../rule.js",
        "@scope/name/../../../rule.js",
    ])("should reject the path or the URL %s before the resolver runs", (id) => {
        const requestedNames: string[] = [];
        registerResolveHook((moduleName) => {
            requestedNames.push(moduleName);
            return { url: moduleName };
        });
        const resolver = new SecretLintModuleResolver({});
        assert.throws(() => resolver.resolveRulePackageName(id), /should be a package name/);
        assert.deepStrictEqual(requestedNames, []);
    });
});
describe("loadConfig with a path of an existing file as a rule id", () => {
    const loadedKey = "__secretlintPathRuleIsLoaded";
    let tmpDir: string;
    let ruleFile: string;
    beforeEach(() => {
        tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "secretlint-path-rule-"));
        ruleFile = path.join(tmpDir, "rule.cjs");
        fs.writeFileSync(
            ruleFile,
            `globalThis.${loadedKey} = true;
exports.creator = {
    messages: {},
    meta: { id: "path-rule", recommended: false, type: "scanner", supportedContentTypes: ["text"] },
    create() { return {}; }
};`,
        );
    });
    afterEach(() => {
        fs.rmSync(tmpDir, { recursive: true, force: true });
        Reflect.deleteProperty(globalThis, loadedKey);
    });
    const assertNotLoaded = async (id: string) => {
        fs.writeFileSync(path.join(tmpDir, ".secretlintrc.json"), JSON.stringify({ rules: [{ id }] }));
        await assert.rejects(loadConfig({ cwd: tmpDir }), /should be a package name/);
        assert.strictEqual(Reflect.get(globalThis, loadedKey), undefined);
    };
    it("should not run the file of an absolute path", async () => {
        await assertNotLoaded(ruleFile);
    });
    it("should not run the file of a file URL", async () => {
        await assertNotLoaded(pathToFileURL(ruleFile).href);
    });
    // A drive of Windows can not be left with "..", and the temporary directory can be on another drive
    it.skipIf(process.platform === "win32")("should not run the file of a path that leaves node_modules", async () => {
        const id = `name/${"../".repeat(30)}${ruleFile.slice(1)}`;
        // Node.js resolves this id to the file
        assert.strictEqual(createRequire(import.meta.url).resolve(id), fs.realpathSync(ruleFile));
        await assertNotLoaded(id);
    });
});
