import assert from "node:assert";
import {
    registerFallbackResolveHook,
    registerResolveHook,
    registerImportHook,
    dynamicImport,
    ResolverContext,
    tryResolve,
    clearHooks,
    getPackageJson,
} from "../src/index.js";

describe("@secretlint/resolver", () => {
    const myModuleURL = "file:///path/to/my-module.js";
    beforeEach(() => {
        // Define a resolve hook
        const myResolveHook = (specifier: string, _context: ResolverContext) => {
            if (specifier === "my-module") {
                return { url: "file:///path/to/my-module.js" };
            }
            return undefined;
        };

        // Define an import hook
        const myImportHook = async (specifier: string, _context: ResolverContext) => {
            if (specifier === "my-module") {
                return { exports: { default: "My Module" } };
            }
            return undefined;
        };

        // Register the hooks
        registerResolveHook(myResolveHook);
        registerImportHook(myImportHook);
    });
    afterEach(() => {
        clearHooks();
    });

    describe("tryResolve", () => {
        it("should resolve my-module correctly", () => {
            const result = tryResolve("my-module", {
                parentImportMeta: import.meta,
                parentModule: "formatter",
            });
            assert.strictEqual(result, myModuleURL);
        });
        it("should not resolve other-module", () => {
            const result = tryResolve("other-module", {
                parentImportMeta: import.meta,
                parentModule: "formatter",
            });
            assert.ok(!result);
        });
        describe("with a fallback hook", () => {
            const context: ResolverContext = { parentImportMeta: import.meta, parentModule: "formatter" };
            it("should call the hook only when the package is not found", () => {
                const calls: string[] = [];
                registerFallbackResolveHook((specifier) => {
                    calls.push(specifier);
                    return { url: "/path/to/fallback.js" };
                });
                assert.strictEqual(tryResolve("my-module", context), myModuleURL);
                assert.ok(tryResolve("vitest", context));
                assert.deepStrictEqual(calls, []);
                assert.strictEqual(tryResolve("other-module", context), "/path/to/fallback.js");
                assert.deepStrictEqual(calls, ["other-module"]);
            });
            it("should return undefined when the hook throws", () => {
                registerFallbackResolveHook(() => {
                    throw new Error("not found");
                });
                assert.strictEqual(tryResolve("other-module", context), undefined);
            });
        });
    });
    describe("dynamicImport", () => {
        it("should resolve and import my-module correctly", async () => {
            const result = await dynamicImport("my-module", {
                parentImportMeta: import.meta,
                parentModule: "formatter",
            });
            assert.ok(result.exports);
            assert.strictEqual(result.exports.default, "My Module");
        });
        it("should not resolve and import other-module", async () => {
            await assert.rejects(async () => {
                await dynamicImport("other-module", {
                    parentImportMeta: import.meta,
                    parentModule: "formatter",
                });
            });
        });
    });
    describe("getPackageJson", () => {
        it("should return package.json", () => {
            const result = getPackageJson(import.meta.url);
            assert.ok(result);
        });
        it("should return undefined", () => {
            const result = getPackageJson("/root");
            assert.ok(!result);
        });
    });
});
