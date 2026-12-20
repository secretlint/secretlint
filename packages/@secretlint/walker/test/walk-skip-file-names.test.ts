import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, realpathSync, symlinkSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { walkSync } from "../src/index.js";

// root/
//   app/                      <- cwd
//     a.js
//     .secretlintrc.json
//     src/.secretlintrc.json
//     lib/.SecretlintRC.JSON
//     src/.secretlintrc.json.bak
//     dir/.secretlintrc.json/x.js  (a directory with the name of a file)
//   shared/
//     e.js
//     .secretlintrc.json
let root: string;
const files = [
    "app/a.js",
    "app/.secretlintrc.json",
    "app/src/.secretlintrc.json",
    "app/lib/.SecretlintRC.JSON",
    "app/src/.secretlintrc.json.bak",
    "app/dir/.secretlintrc.json/x.js",
    "shared/e.js",
    "shared/.secretlintrc.json",
];
const run = (
    patterns: string[] | undefined,
    options: { ignoreCase?: boolean; followSymlinks?: boolean; listSymlinks?: boolean } = {},
) =>
    walkSync({
        cwd: path.join(root, "app"),
        patterns,
        skipFileNames: [".secretlintrc.json"],
        ignoreCase: options.ignoreCase,
        followSymlinks: options.followSymlinks,
        listSymlinks: options.listSymlinks,
        dot: true,
    })
        .map((p) => path.relative(root, p).replaceAll("\\", "/"))
        .sort();

describe("walk - skipFileNames", () => {
    beforeAll(() => {
        root = realpathSync(mkdtempSync(path.join(os.tmpdir(), "walker-skip-file-names-")));
        for (const file of files) {
            mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
            writeFileSync(path.join(root, file), "");
        }
    });
    afterAll(() => {
        rmSync(root, { recursive: true, force: true });
    });

    it("skips a file with the name in every directory, and only the whole name", () => {
        expect(run(undefined)).toEqual([
            "app/a.js",
            "app/dir/.secretlintrc.json/x.js",
            "app/lib/.SecretlintRC.JSON",
            "app/src/.secretlintrc.json.bak",
        ]);
    });

    it("folds the case of the names with ignoreCase", () => {
        expect(run(undefined, { ignoreCase: true })).toEqual([
            "app/a.js",
            "app/dir/.secretlintrc.json/x.js",
            "app/src/.secretlintrc.json.bak",
        ]);
    });

    it("skips a file with the name outside cwd", () => {
        expect(run(["../shared/**/*"])).toEqual(["shared/e.js"]);
    });

    it("skips a file with the name given as a path", () => {
        expect(run([".secretlintrc.json"])).toEqual([]);
        expect(run(["src/.secretlintrc.json"])).toEqual([]);
        expect(run(["../shared/.secretlintrc.json"])).toEqual([]);
    });

    it("does not skip a directory with the name", () => {
        expect(run(["dir/.secretlintrc.json"])).toEqual(["app/dir/.secretlintrc.json/x.js"]);
    });

    it("skips a link with the name that is listed without being followed", () => {
        const link = path.join(root, "app", "linked", ".secretlintrc.json");
        mkdirSync(path.dirname(link), { recursive: true });
        try {
            symlinkSync(path.join(root, "app", "a.js"), link);
        } catch {
            return; // symlinks are not available (Windows without the privilege)
        }
        try {
            expect(run(["linked/**/*"], { followSymlinks: false, listSymlinks: true })).toEqual([]);
            expect(run(["linked/.secretlintrc.json"], { followSymlinks: false, listSymlinks: true })).toEqual([]);
        } finally {
            rmSync(path.dirname(link), { recursive: true, force: true });
        }
    });
});
