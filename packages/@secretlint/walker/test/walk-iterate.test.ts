import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { GlobPatternError, walkIterateSync, walkSync } from "../src/index.js";

describe("walkIterateSync", () => {
    let cwd: string;
    beforeEach(() => {
        cwd = fs.mkdtempSync(path.join(os.tmpdir(), "secretlint-walker-iterate-"));
        for (const file of ["a/1.txt", "a/2.log", "b/c/3.txt", "b/4.txt", "5.txt"]) {
            fs.mkdirSync(path.dirname(path.join(cwd, file)), { recursive: true });
            fs.writeFileSync(path.join(cwd, file), "");
        }
        fs.writeFileSync(path.join(cwd, ".gitignore"), "*.log\n");
    });
    afterEach(() => {
        fs.rmSync(cwd, { recursive: true, force: true });
    });

    it.each([
        ["all files", undefined],
        ["a glob", ["**/*.txt"]],
        ["overlapping patterns", ["b", "b/**/*.txt", "5.txt", "a/1.txt"]],
    ])("yields the same files in the same order as walkSync(): %s", (_, patterns) => {
        const options = { cwd, patterns, ignoreFileNames: [".gitignore"] };
        const files = [...walkIterateSync(options)];
        expect(files.length).toBeGreaterThan(0);
        expect(files).toEqual(walkSync(options));
    });

    it("finds files while it is iterated", () => {
        const files = walkIterateSync({ cwd, patterns: ["a/1.txt", "b/**/*.txt"], ignoreFileNames: [] });
        expect(files.next().value).toContain("1.txt");
        // "b" is not read yet
        fs.writeFileSync(path.join(cwd, "b", "new.txt"), "");
        expect([...files].map((file) => path.basename(file))).toContain("new.txt");
    });

    it("throws the error of a pattern from the iteration", () => {
        const files = walkIterateSync({ cwd, patterns: ["{a,b}".repeat(30)], ignoreFileNames: [] });
        expect(() => files.next()).toThrow(GlobPatternError);
    });
});
