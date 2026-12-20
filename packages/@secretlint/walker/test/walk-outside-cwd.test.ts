import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, realpathSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { walkSync } from "../src/index.js";

// root/
//   app/               <- cwd
//     .gitignore       "*.log"
//     a.log
//     a.md
//   shared/
//     .gitignore       "*.md"
//     a.md
//     sub/
//       .gitignore     "*.txt"
//       b.md
//       b.txt
let root: string;
const rel = (paths: string[]) => paths.map((p) => path.relative(root, p).replaceAll("\\", "/")).sort();

describe("walk - ignore files outside cwd", () => {
    beforeAll(() => {
        root = realpathSync(mkdtempSync(path.join(os.tmpdir(), "walker-outside-cwd-")));
        mkdirSync(path.join(root, "app"));
        mkdirSync(path.join(root, "shared", "sub"), { recursive: true });
        writeFileSync(path.join(root, "app", ".gitignore"), "*.log\n");
        writeFileSync(path.join(root, "app", "a.log"), "");
        writeFileSync(path.join(root, "app", "a.md"), "");
        writeFileSync(path.join(root, "shared", ".gitignore"), "*.md\n");
        writeFileSync(path.join(root, "shared", "a.md"), "");
        writeFileSync(path.join(root, "shared", "sub", ".gitignore"), "*.txt\n");
        writeFileSync(path.join(root, "shared", "sub", "b.md"), "");
        writeFileSync(path.join(root, "shared", "sub", "b.txt"), "");
    });
    afterAll(() => {
        rmSync(root, { recursive: true, force: true });
    });
    const run = (patterns: string[]) =>
        rel(walkSync({ cwd: path.join(root, "app"), patterns, ignoreFileNames: [".gitignore"] }));

    it("does not read the ignore files of the directories that a glob outside cwd walks", () => {
        expect(run(["../shared/**/*.md"])).toEqual(["shared/a.md", "shared/sub/b.md"]);
        expect(run(["../shared/**/*.txt"])).toEqual(["shared/sub/b.txt"]);
    });

    it("selects the same files for a glob outside cwd as for their paths", () => {
        const byGlob = run(["../shared/sub/*"]);
        const byPath = run(["../shared/sub/.gitignore", "../shared/sub/b.md", "../shared/sub/b.txt"]);
        expect(byGlob).toEqual(["shared/sub/b.md", "shared/sub/b.txt"]);
        expect(byPath).toEqual([...byGlob, "shared/sub/.gitignore"].sort());
    });

    it("does not read the ignore files below a directory path outside cwd", () => {
        expect(run(["../shared"])).toEqual([
            "shared/.gitignore",
            "shared/a.md",
            "shared/sub/.gitignore",
            "shared/sub/b.md",
            "shared/sub/b.txt",
        ]);
    });

    it("reads the ignore files of cwd when a glob that starts above cwd reaches it", () => {
        expect(run(["../*/*.{md,log}"])).toEqual(["app/a.md", "shared/a.md"]);
    });
});

describe("walk - an absolute glob whose first segment has glob characters", () => {
    let dir: string;
    beforeAll(() => {
        dir = realpathSync(mkdtempSync(path.join(os.tmpdir(), "walker-absolute-glob-")));
        writeFileSync(path.join(dir, "a.md"), "");
        writeFileSync(path.join(dir, "b.txt"), "");
    });
    afterAll(() => {
        rmSync(dir, { recursive: true, force: true });
    });

    it.skipIf(process.platform === "win32")("walks from the root of the file system, not from cwd", () => {
        // /tmp/walker-absolute-glob-xxx → /[t]mp/walker-absolute-glob-xxx/*.md
        const [first, ...rest] = dir.split("/").filter(Boolean) as [string, ...string[]];
        const pattern = `/[${first[0]}]${first.slice(1)}/${rest.join("/")}/*.md`;
        // cwd has a file with the same relative path, which must not be selected
        const cwd = realpathSync(mkdtempSync(path.join(os.tmpdir(), "walker-absolute-cwd-")));
        try {
            mkdirSync(path.join(cwd, first, ...rest), { recursive: true });
            writeFileSync(path.join(cwd, first, ...rest, "a.md"), "");
            expect(walkSync({ cwd, patterns: [pattern] })).toEqual([path.join(dir, "a.md")]);
        } finally {
            rmSync(cwd, { recursive: true, force: true });
        }
    });
});
