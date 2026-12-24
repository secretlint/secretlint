import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { toDisplayPath, toFileSystemPath, walkSync, type WalkOptions } from "../src/index.js";

const hasGit = spawnSync("git", ["--version"]).status === 0;

// The file systems of macOS and Windows do not have a name that is not valid UTF-8
describe.skipIf(process.platform !== "linux")("walk names that are not valid UTF-8", () => {
    let root: string;
    // The names are in Latin-1: a character is a byte
    const bytes = (name: string): Buffer => Buffer.concat([Buffer.from(`${root}/`), Buffer.from(name, "latin1")]);
    const write = (name: string, content: string | Buffer = Buffer.from(name)): void => {
        const filePath = bytes(name);
        fs.mkdirSync(filePath.subarray(0, filePath.lastIndexOf("/")), { recursive: true });
        fs.writeFileSync(filePath, content);
    };
    const walk = (options: Partial<WalkOptions> = {}): string[] =>
        walkSync({ cwd: root, patterns: ["**/*"], dot: true, ...options });
    const show = (files: string[]): string[] => files.map((file) => toDisplayPath(file).slice(root.length + 1)).sort();

    beforeEach(() => {
        root = fs.mkdtempSync(path.join(os.tmpdir(), "walker-name-"));
    });
    afterEach(() => {
        fs.rmSync(root, { recursive: true, force: true });
    });

    it("returns paths that open the files, also for names that differ only in such a byte", () => {
        for (const name of ["caf\xE8.txt", "caf\xE9.txt", "d\xE9/a.txt", "d\xE9/sub/\xFF.txt", "ok.txt"]) write(name);
        const files = walk();
        expect(show(files)).toEqual(["caf\\xE8.txt", "caf\\xE9.txt", "d\\xE9/a.txt", "d\\xE9/sub/\\xFF.txt", "ok.txt"]);
        expect(files.map((file) => fs.readFileSync(toFileSystemPath(file), "utf8")).sort()).toEqual(
            ["caf\xE8.txt", "caf\xE9.txt", "d\xE9/a.txt", "d\xE9/sub/\xFF.txt", "ok.txt"].sort(),
        );
    });
    it("matches such a byte as one character of a glob", () => {
        for (const name of ["caf\xE9.txt", "d\xE9/a.txt"]) write(name);
        expect(show(walk({ patterns: ["caf?.txt"] }))).toEqual(["caf\\xE9.txt"]);
        expect(show(walk({ patterns: ["d*/*.txt"] }))).toEqual(["d\\xE9/a.txt"]);
        expect(show(walk({ patterns: ["**/*", "!d?/**"] }))).toEqual(["caf\\xE9.txt"]);
    });
    it("accepts a path that it returned", () => {
        for (const name of ["d\xE8/a.txt", "d\xE9/a.txt"]) write(name);
        const [file] = walk();
        expect(walk({ patterns: [file as string] })).toEqual([file]);
        expect(walk({ patterns: [path.dirname(file as string)] })).toEqual([file]);
    });
    it("finds the files of a path in which Node.js replaced such a byte", () => {
        for (const name of ["d\xE9/caf\xE8.txt", "d\xE9/caf\xE9.txt", "d\xE9/other.txt", "ok.txt"]) write(name);
        expect(show(walk({ patterns: ["d\uFFFD/caf\uFFFD.txt"] }))).toEqual([
            "d\\xE9/caf\\xE8.txt",
            "d\\xE9/caf\\xE9.txt",
        ]);
        expect(show(walk({ patterns: ["d\uFFFD/other.txt"], noGlob: true }))).toEqual(["d\\xE9/other.txt"]);
        expect(walk({ patterns: ["no/\uFFFD", "x\uFFFD"] })).toEqual([]);
    });
    it("finds a path in which Node.js replaced such a byte, also with glob characters or an ambiguous directory", () => {
        for (const name of ["caf\xE9[1].txt", "!\xE9.txt", "dir\xE8", "dir\xE9/a.txt"]) write(name);
        expect(show(walk({ patterns: ["caf\uFFFD[1].txt"] }))).toEqual(["caf\\xE9[1].txt"]);
        expect(show(walk({ patterns: ["!\uFFFD.txt"] }))).toEqual(["!\\xE9.txt"]);
        expect(show(walk({ patterns: ["dir\uFFFD/a.txt"] }))).toEqual(["dir\\xE9/a.txt"]);
    });
    it("reads the ignore file in such a directory", () => {
        for (const name of ["d\xE9/a.txt", "d\xE9/b.txt"]) write(name);
        write("d\xE9/.gitignore", "a.txt\n");
        expect(show(walk({ ignoreFileNames: [".gitignore"] }))).toEqual(["d\\xE9/.gitignore", "d\\xE9/b.txt"]);
    });
    it("follows a link to such a directory once", () => {
        write("d\xE9/a.txt");
        fs.symlinkSync(Buffer.from("d\xE9", "latin1"), path.join(root, "link1"));
        fs.symlinkSync(Buffer.from("d\xE9", "latin1"), path.join(root, "link2"));
        expect(show(walk({ patterns: ["link*/**"], followSymlinks: true }))).toHaveLength(1);
        expect(show(walk({ followSymlinks: false }))).toEqual(["d\\xE9/a.txt"]);
    });
    it.skipIf(!hasGit)("ignores the same files as Git", () => {
        const names = ["caf\xE8.txt", "caf\xE9.txt", "caf\xC3\xA9.txt", "d\xE9/a.txt", "d\xE9/b.log", "x/\xE9\xE8"];
        const rules = [
            "caf?.txt",
            "caf??.txt",
            "caf*.txt",
            "caf\xE9.txt",
            "/caf\xE9.txt",
            "caf[\xE9].txt",
            "caf[\xE0-\xE8].txt",
            "caf[!a].txt",
            "caf\xC3\xA9.txt",
            "*\xE9.txt",
            "d\xE9/",
            "d\xE9/*.log",
            "d?/a.txt",
            "**/\xE9*",
            "x/??",
            "x/?",
        ];
        spawnSync("git", ["init", "-q", root]);
        for (const name of names) write(name);
        for (const rule of rules) {
            write(".gitignore", Buffer.from(`${rule}\n`, "latin1"));
            const listed = spawnSync(
                "git",
                `-c core.ignorecase=false -c core.excludesFile=/no-such-file ls-files --others --exclude-standard -z`.split(
                    " ",
                ),
                { cwd: root },
            );
            const expected = listed.stdout.toString("latin1").split("\0").filter(Boolean).sort();
            const actual = walk({ ignoreFileNames: [".gitignore"], skipDirectoryNames: [".git"] })
                .map((file) =>
                    Buffer.from(toFileSystemPath(file))
                        .toString("latin1")
                        .slice(root.length + 1),
                )
                .sort();
            expect(actual, rule).toEqual(expected);
        }
    });
});
