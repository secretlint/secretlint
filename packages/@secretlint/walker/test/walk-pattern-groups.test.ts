import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { mkdir, mkdtemp, writeFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { walkSync, GlobPatternError } from "../src/index.js";

/**
 * The walker splits a glob pattern into the directory to walk and the rest.
 * These tests are for patterns where the split must not change what the whole pattern means.
 */
describe("walk - a glob pattern means the same after it is split into a directory and the rest", () => {
    let cwd: string;
    beforeAll(async () => {
        cwd = await mkdtemp(path.join(os.tmpdir(), "walker-pattern-groups-"));
        await mkdir(path.join(cwd, "src", "lib"), { recursive: true });
        await mkdir(path.join(cwd, "test"));
        await mkdir(path.join(cwd, "docs"));
        for (const file of [
            "src/main.ts",
            "src/other.ts",
            "src/style.css",
            "src/lib/b.ts",
            "test/a.ts",
            "docs/c.ts",
            "!keep.txt",
        ]) {
            await writeFile(path.join(cwd, file), "x");
        }
    });
    afterAll(async () => {
        if (cwd) await rm(cwd, { recursive: true, force: true });
    });
    const find = (patterns: string[]) =>
        walkSync({ cwd, patterns, dot: true })
            .map((file) => path.relative(cwd, file).replaceAll("\\", "/"))
            .sort();

    it("`!(...)` after a directory is a group, not an exclusion", () => {
        expect(find(["src/!(main).ts"])).toEqual(["src/other.ts"]);
        expect(find(["src/!(lib)/*.ts"])).toEqual([]);
        expect(find(["./src/!(main|other).*"])).toEqual(["src/style.css"]);
    });

    it("`!` at the start of a pattern is an exclusion, for all the directories that are walked", () => {
        expect(find(["**/*.ts", "!src/**"])).toEqual(["docs/c.ts", "test/a.ts"]);
        expect(find(["src/**", "!src/lib/**"])).toEqual(["src/main.ts", "src/other.ts", "src/style.css"]);
        expect(find(["src/**", "test/**", "!**/*.css", "!test/**"])).toEqual([
            "src/lib/b.ts",
            "src/main.ts",
            "src/other.ts",
        ]);
        // Also without glob characters, and for a directory or a file that is given as a path
        expect(find(["src/*.ts", "!src/main.ts"])).toEqual(["src/other.ts"]);
        expect(find(["src", "!**/*.css"])).toEqual(["src/lib/b.ts", "src/main.ts", "src/other.ts"]);
        expect(find(["src/main.ts", "src/other.ts", "!**/main.ts"])).toEqual(["src/other.ts"]);
    });

    it("only exclusions select all other files", () => {
        expect(find(["!src/**", "!*.txt"])).toEqual(["docs/c.ts", "test/a.ts"]);
    });

    it("a pattern that starts with `!` is an exclusion, also when a file of that name exists", () => {
        // All files but `keep.txt`: the file `!keep.txt` is one of them
        expect(find(["!keep.txt"]).length).toBeGreaterThan(1);
        expect(find(["!keep.txt"])).toEqual(find(["**/*", "!keep.txt"]));
        expect(walkSync({ cwd, patterns: ["!keep.txt"], noGlob: true }).map((file) => path.basename(file))).toEqual([
            "!keep.txt",
        ]);
    });

    it("braces are expanded before the directory to walk is chosen", () => {
        expect(find(["{src,test}/**/*.ts"])).toEqual(["src/lib/b.ts", "src/main.ts", "src/other.ts", "test/a.ts"]);
        expect(find(["{src/lib,docs}/*.ts"])).toEqual(["docs/c.ts", "src/lib/b.ts"]);
        // As Node.js: `src/../test` is `test`
        expect(find(["src/{../test,lib}/**/*.ts"])).toEqual(["src/lib/b.ts", "test/a.ts"]);
        expect(find(["{src,src}/*.css"])).toEqual(["src/style.css"]);
    });

    it("a member of braces that can match nothing does not change what the others select", () => {
        const withIgnoreFiles = (patterns: string[]) =>
            walkSync({ cwd, patterns, dot: true, ignoreFileNames: [".gitignore"] })
                .map((file) => path.relative(cwd, file).replaceAll("\\", "/"))
                .sort();
        // The directory is a file, or it does not exist
        expect(withIgnoreFiles(["{src,!keep.txt}/*.ts"])).toEqual(["src/main.ts", "src/other.ts"]);
        expect(withIgnoreFiles(["{src,src/main.ts/x,nothere}/*.ts"])).toEqual(["src/main.ts", "src/other.ts"]);
        expect(withIgnoreFiles(["src/main.ts/**/*.ts"])).toEqual([]);
        // A pattern that ends with `/` matches no file, as for Node.js: it is not the directory `src`
        expect(find(["{src/,docs/c.ts}"])).toEqual(["docs/c.ts"]);
        expect(find(["{src,test}/"])).toEqual([]);
        // An empty member makes a pattern that starts with `/`, which matches no path from `cwd`
        expect(find(["{src/lib,}/*.ts"])).toEqual(["src/lib/b.ts"]);
        expect(find(["{src,}/**/*.ts"])).toEqual(["src/lib/b.ts", "src/main.ts", "src/other.ts"]);
    });

    it("a pattern over a limit is an error also when a directory selects the same files", () => {
        const codeOf = (patterns: string[]): string => {
            try {
                find(patterns);
            } catch (error) {
                // The error names the entry of `patterns`, not only the part after the directory or the `!`
                if (error instanceof GlobPatternError) return patterns.includes(error.pattern) ? error.code : "?";
                throw error;
            }
            return "";
        };
        expect(codeOf(["src/log{1..2000}.txt"])).toBe("TOO_MANY_BRACE_EXPANSIONS");
        expect(codeOf([`./src/lib/${"a".repeat(5000)}*`])).toBe("PATTERN_TOO_LONG");
        expect(codeOf(["**/*", `!src/${"!(a)".repeat(8)}`])).toBe("TOO_MANY_NEGATIONS");
        expect(codeOf(["src", "src/log{1..2000}.txt"])).toBe("TOO_MANY_BRACE_EXPANSIONS");
        expect(codeOf(["src", `src/${"!(a)".repeat(8)}`])).toBe("TOO_MANY_NEGATIONS");
        expect(codeOf(["src", "!{1..2000}"])).toBe("TOO_MANY_BRACE_EXPANSIONS");
    });
});
