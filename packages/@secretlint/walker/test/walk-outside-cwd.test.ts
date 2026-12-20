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

describe("walk - exclusions in a walk that starts above cwd", () => {
    let dir: string;
    beforeAll(() => {
        // dir/app/{a.md,ignored.md,sub/ignored.md}, dir/other/{a.md,ignored.md}
        dir = realpathSync(mkdtempSync(path.join(os.tmpdir(), "walker-above-exclusion-")));
        mkdirSync(path.join(dir, "app", "sub"), { recursive: true });
        mkdirSync(path.join(dir, "other"));
        for (const file of ["app/a.md", "app/ignored.md", "app/sub/ignored.md", "other/a.md", "other/ignored.md"]) {
            writeFileSync(path.join(dir, file), "");
        }
    });
    afterAll(() => {
        rmSync(dir, { recursive: true, force: true });
    });
    const run = (patterns: string[]) =>
        walkSync({ cwd: path.join(dir, "app"), patterns })
            .map((p) => path.relative(dir, p).replaceAll("\\", "/"))
            .sort();

    it("matches an exclusion with the path from cwd", () => {
        expect(run(["../*/**/*.md", "!ignored.md"])).toEqual([
            "app/a.md",
            "app/sub/ignored.md",
            "other/a.md",
            "other/ignored.md",
        ]);
        expect(run(["../*/**/*.md", "!**/ignored.md"])).toEqual(["app/a.md", "other/a.md", "other/ignored.md"]);
    });

    it.skipIf(process.platform === "win32")("matches an exclusion from cwd for an absolute glob from /", () => {
        const [first, ...rest] = dir.split("/").filter(Boolean) as [string, ...string[]];
        const pattern = `/[${first[0]}]${first.slice(1)}/${rest.join("/")}/app/*.md`;
        expect(run([pattern, "!ignored.md"])).toEqual(["app/a.md"]);
    });
});

describe("walk - an absolute glob from a member of braces", () => {
    it.skipIf(process.platform === "win32")("keeps `//` from `{/,docs}/` and drops `/` from an empty member", () => {
        const cwd = realpathSync(mkdtempSync(path.join(os.tmpdir(), "walker-brace-root-")));
        try {
            mkdirSync(path.join(cwd, "docs"));
            writeFileSync(path.join(cwd, "docs", "a.md"), "");
            const rel = (paths: string[]) => paths.map((p) => path.relative(cwd, p).replaceAll("\\", "/"));
            // `{docs,}/*.md` is `docs/*.md` and `/*.md`, and the second one comes only from the empty member
            expect(rel(walkSync({ cwd, patterns: ["{docs,}/*.md"] }))).toEqual(["docs/a.md"]);
            // `{/,docs}/...` gives `//...`, where `/` is written by the user, so it is walked from `/`
            const [first, ...rest] = cwd.split("/").filter(Boolean) as [string, ...string[]];
            const pattern = `{/,docs}/[${first[0]}]${first.slice(1)}/${rest.join("/")}/docs/*.md`;
            expect(walkSync({ cwd, patterns: [pattern] })).toEqual([path.join(cwd, "docs", "a.md")]);
        } finally {
            rmSync(cwd, { recursive: true, force: true });
        }
    });
});
