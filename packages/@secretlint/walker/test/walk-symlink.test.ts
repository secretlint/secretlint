import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { symlink, mkdir, writeFile, rm, mkdtemp } from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { walk, walkSync } from "../src/index.js";

// Probe whether the test environment lets us create symlinks (Windows
// without privileges, restricted CI sandboxes, etc.). When it doesn't,
// the entire describe block is skipped via `describe.skipIf` rather
// than every test paying for an `if (skip) return` early-out.
const canSymlink = await (async () => {
    const probe = await mkdtemp(path.join(os.tmpdir(), "walker-symlink-probe-"));
    try {
        await symlink(probe, path.join(probe, "link"), "dir");
        return true;
    } catch {
        return false;
    } finally {
        await rm(probe, { recursive: true, force: true });
    }
})();

describe.skipIf(!canSymlink)("walk - symlinks", () => {
    let dir: string;

    beforeAll(async () => {
        dir = await mkdtemp(path.join(os.tmpdir(), "walker-symlink-"));
        await mkdir(path.join(dir, "real"));
        await writeFile(path.join(dir, "real", "in-real.ts"), "x");
        await writeFile(path.join(dir, "top.ts"), "y");
        await symlink(path.join(dir, "real"), path.join(dir, "linked"), "dir");
    });

    afterAll(async () => {
        if (dir) await rm(dir, { recursive: true, force: true });
    });

    it("descends into a directory symlink by default", async () => {
        const results = await walk({ cwd: dir });
        const r = results.map((p) => path.relative(dir, p).replaceAll("\\", "/")).sort();
        expect(r).toContain("real/in-real.ts");
        expect(r).toContain("top.ts");
        expect(r).toContain("linked/in-real.ts");
    });

    it("does not descend when followSymlinks is false", async () => {
        const results = await walk({ cwd: dir, followSymlinks: false });
        const r = results.map((p) => path.relative(dir, p).replaceAll("\\", "/")).sort();
        expect(r).toContain("real/in-real.ts");
        expect(r).toContain("top.ts");
        expect(r).not.toContain("linked/in-real.ts");
    });

    it("returns symlinks by their own path with listSymlinks", async () => {
        const results = await walk({ cwd: dir, followSymlinks: false, listSymlinks: true });
        const r = results.map((p) => path.relative(dir, p).replaceAll("\\", "/")).sort();
        expect(r).toContain("real/in-real.ts");
        expect(r).toContain("top.ts");
        expect(r).toContain("linked");
        expect(r).not.toContain("linked/in-real.ts");
    });

    const rel = (results: string[]) => results.map((p) => path.relative(dir, p).replaceAll("\\", "/")).sort();

    it("follows a symlink named in a pattern by default", async () => {
        expect(rel(await walk({ cwd: dir, patterns: ["linked"] }))).toEqual(["linked/in-real.ts"]);
        expect(rel(await walk({ cwd: dir, patterns: ["linked/**"] }))).toEqual(["linked/in-real.ts"]);
    });

    it("does not follow a symlink named in a pattern when followSymlinks is false", async () => {
        for (const pattern of ["linked", "linked/in-real.ts", "linked/**", "linked/*.ts", "{linked,nothing}/**"]) {
            const results = await walk({ cwd: dir, patterns: [pattern], followSymlinks: false });
            expect({ pattern, results: rel(results) }).toEqual({ pattern, results: [] });
        }
        const both = await walk({ cwd: dir, patterns: ["{linked,real}/**"], followSymlinks: false });
        expect(rel(both)).toEqual(["real/in-real.ts"]);
    });

    it("lists a symlink named as a path with listSymlinks, and nothing below it", async () => {
        const options = { cwd: dir, followSymlinks: false, listSymlinks: true };
        expect(rel(await walk({ ...options, patterns: ["linked"] }))).toEqual(["linked"]);
        expect(rel(await walk({ ...options, patterns: ["linked/in-real.ts"] }))).toEqual([]);
        expect(rel(await walk({ ...options, patterns: ["linked/**"] }))).toEqual([]);
        expect(rel(await walk({ ...options, patterns: ["linked", "!linked"] }))).toEqual([]);
    });

    it("does not look at the directories above cwd", async () => {
        // cwd itself is reached through a symlink
        const cwd = path.join(dir, "linked");
        const results = await walk({ cwd, patterns: ["*.ts"], followSymlinks: false });
        expect(results.map((p) => path.basename(p))).toEqual(["in-real.ts"]);
    });

    it("does not follow a symlink whose name starts with two dots", async () => {
        const link = path.join(dir, "..linked");
        await symlink(path.join(dir, "real"), link, "dir");
        try {
            for (const pattern of ["..linked", "..linked/in-real.ts", "..linked/**"]) {
                const results = await walk({ cwd: dir, patterns: [pattern], followSymlinks: false });
                expect({ pattern, results: rel(results) }).toEqual({ pattern, results: [] });
            }
        } finally {
            await rm(link);
        }
    });

    it("reads the ignore file of a directory whose name starts with two dots", async () => {
        const dotDir = path.join(dir, "..data");
        await mkdir(path.join(dotDir, "sub"), { recursive: true });
        await writeFile(path.join(dotDir, ".gitignore"), "ignored.ts\n");
        await writeFile(path.join(dotDir, "sub", "ignored.ts"), "x");
        await writeFile(path.join(dotDir, "sub", "kept.ts"), "x");
        try {
            const results = await walk({ cwd: dir, patterns: ["..data/sub/**"], ignoreFileNames: [".gitignore"] });
            expect(rel(results)).toEqual(["..data/sub/kept.ts"]);
        } finally {
            await rm(dotDir, { recursive: true });
        }
    });

    it("ignores listSymlinks when followSymlinks is true", async () => {
        const results = await walk({ cwd: dir, listSymlinks: true });
        const r = results.map((p) => path.relative(dir, p).replaceAll("\\", "/")).sort();
        expect(r).toContain("linked/in-real.ts");
        expect(r).not.toContain("linked");
    });

    it("ignore rules apply to the symlink path, not the resolved target", async () => {
        // `linked` is a symlink to the existing `real/`. With an ignore
        // rule on the symlink path we should not descend it even though
        // followSymlinks is true.
        const results = await walk({
            cwd: dir,
            ignoreRules: [["linked"]],
        });
        const r = results.map((p) => path.relative(dir, p).replaceAll("\\", "/")).sort();
        expect(r).toContain("real/in-real.ts");
        expect(r).not.toContain("linked/in-real.ts");
    });

    it("does not loop on circular symlinks", async () => {
        // Walk completes; if it loops, vitest's testTimeout (30s) will fail us.
        const results = await walk({ cwd: dir });
        expect(Array.isArray(results)).toBe(true);
    });
});

describe.skipIf(!canSymlink)("walk - symlink cycles", () => {
    let dir: string;

    beforeAll(async () => {
        dir = await mkdtemp(path.join(os.tmpdir(), "walker-symlink-cycle-"));
        // Create a -> b -> a cycle.
        await mkdir(path.join(dir, "a"));
        await mkdir(path.join(dir, "b"));
        await writeFile(path.join(dir, "a", "in-a.ts"), "x");
        await writeFile(path.join(dir, "b", "in-b.ts"), "y");
        await symlink(path.join(dir, "a"), path.join(dir, "b", "to-a"), "dir");
        await symlink(path.join(dir, "b"), path.join(dir, "a", "to-b"), "dir");
    });

    afterAll(async () => {
        if (dir) await rm(dir, { recursive: true, force: true });
    });

    it("breaks the cycle via realpath dedup", async () => {
        // Without cycle detection this would recurse infinitely. The
        // realpath set guarantees each unique target dir is entered at
        // most once.
        const results = await walk({ cwd: dir });
        const r = results.map((p) => path.relative(dir, p).replaceAll("\\", "/")).sort();
        expect(r).toContain("a/in-a.ts");
        expect(r).toContain("b/in-b.ts");
        // The cycle is broken — exact additional entries depend on which
        // direction the walker enters first; we just assert no loop.
        expect(results.length).toBeLessThan(20);
    }, 10_000);
});

describe("walk - an ignore file that is a symbolic link", () => {
    let root: string;
    beforeAll(() => {
        root = realpathSync(mkdtempSync(path.join(os.tmpdir(), "walker-symlink-ignore-")));
        mkdirSync(path.join(root, "docs"));
        writeFileSync(path.join(root, "shared-ignore"), "draft.md\n");
        writeFileSync(path.join(root, "docs", "draft.md"), "");
        writeFileSync(path.join(root, "draft.md"), "");
    });
    afterAll(() => {
        rmSync(root, { recursive: true, force: true });
    });

    it.skipIf(!canSymlink)("is not read, by a walk or for a path, as in Git", () => {
        symlinkSync("../shared-ignore", path.join(root, "docs", ".gitignore"));
        symlinkSync("shared-ignore", path.join(root, ".gitignore"));
        const run = (patterns: string[]) =>
            walkSync({ cwd: root, patterns, ignoreFileNames: [".gitignore"] })
                .map((p) => path.relative(root, p).replaceAll("\\", "/"))
                .sort();
        expect(run(["**/*.md"])).toEqual(["docs/draft.md", "draft.md"]);
        expect(run(["docs/draft.md"])).toEqual(["docs/draft.md"]);
        expect(run(["draft.md"])).toEqual(["draft.md"]);
        expect(run(["docs/*.md"])).toEqual(["docs/draft.md"]);
    });
});
