import { describe, it, expect } from "vitest";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { walk } from "../src/index.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const fixtureDir = path.join(__dirname, "fixtures", "no-glob");
const toPosix = (p: string): string => (path.sep === "\\" ? p.replaceAll("\\", "/") : p);

describe("walk - noGlob mode", () => {
    it("treats glob-like paths as literal", async () => {
        const target = path.join(fixtureDir, "(group)/a.ts");
        const results = await walk({
            cwd: fixtureDir,
            patterns: [target],
            noGlob: true,
        });
        expect(results).toEqual([toPosix(target)]);
    });

    it("treats [param] as a literal directory", async () => {
        const target = path.join(fixtureDir, "[param]/b.ts");
        const results = await walk({
            cwd: fixtureDir,
            patterns: [target],
            noGlob: true,
        });
        expect(results).toEqual([toPosix(target)]);
    });
});

describe("walk - only the text of a pattern decides whether it is a path or a glob", () => {
    it("reads a pattern with bracket characters as a glob, also when a file of that name exists", async () => {
        const target = path.join(fixtureDir, "[param]/b.ts");
        expect(await walk({ cwd: fixtureDir, patterns: [target] })).toEqual([]);
        expect(await walk({ cwd: fixtureDir, patterns: [target], noGlob: true })).toEqual([toPosix(target)]);
    });

    it("reads a pattern with parenthesis characters as a path: `(` alone is not a glob character", async () => {
        const target = path.join(fixtureDir, "(group)/a.ts");
        const results = await walk({
            cwd: fixtureDir,
            patterns: [target],
        });
        expect(results).toEqual([toPosix(target)]);
    });

    it("reads `[abc].ts` as a class", async () => {
        // `[abc]` is one of the characters a, b, c. `b.ts` is in the directory `[param]/`, not in `cwd`.
        const results = await walk({
            cwd: fixtureDir,
            patterns: ["[abc].ts"],
        });
        expect(results).toEqual([]);
    });

    it("reads `[param]` in a glob as a class, and `(group)` as the characters", async () => {
        const rel = (paths: string[]) => paths.map((p) => path.relative(fixtureDir, p).replaceAll("\\", "/")).sort();
        // `[param]` is one of the characters p, a, r, m, so it does not match the directory `[param]`
        expect(rel(await walk({ cwd: fixtureDir, patterns: ["**/[param]/*.ts"] }))).toEqual([]);
        // `(` without `@`, `?`, `*`, `+` or `!` before it is not syntax
        expect(rel(await walk({ cwd: fixtureDir, patterns: ["**/(group)/*.ts"] }))).toEqual(["(group)/a.ts"]);
    });

    it("selects the files of a directory such as [param] only with noGlob", async () => {
        const rel = (paths: string[]) => paths.map((p) => path.relative(fixtureDir, p).replaceAll("\\", "/")).sort();
        expect(rel(await walk({ cwd: fixtureDir, patterns: ["[param]"] }))).toEqual([]);
        expect(rel(await walk({ cwd: fixtureDir, patterns: ["[param]/b.ts"] }))).toEqual([]);
        expect(rel(await walk({ cwd: fixtureDir, patterns: ["[param]"], noGlob: true }))).toEqual(["[param]/b.ts"]);
        expect(rel(await walk({ cwd: fixtureDir, patterns: ["[param]/b.ts"], noGlob: true }))).toEqual([
            "[param]/b.ts",
        ]);
    });

    it("reads a group such as `@(a|b)` as a glob, though it has no `*`, `?`, `[` or `{`", async () => {
        const rel = (paths: string[]) => paths.map((p) => path.relative(fixtureDir, p).replaceAll("\\", "/")).sort();
        expect(rel(await walk({ cwd: fixtureDir, patterns: ["@(!(x))/a.ts"] }))).toEqual(["(group)/a.ts"]);
    });
});
