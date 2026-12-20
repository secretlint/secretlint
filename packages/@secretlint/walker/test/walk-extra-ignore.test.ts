import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { mkdir, writeFile, rm } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { walk } from "../src/index.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const fixtureDir = path.join(__dirname, "fixtures", "extra-ignore");
const gitDir = path.join(fixtureDir, ".git");
const rel = (paths: string[]) => paths.map((p) => path.relative(fixtureDir, p).replaceAll("\\", "/")).sort();

describe("walk - ignoreRules", () => {
    beforeAll(async () => {
        await mkdir(gitDir, { recursive: true });
        await writeFile(path.join(gitDir, "HEAD"), "x");
    });
    afterAll(async () => {
        await rm(gitDir, { recursive: true, force: true });
    });

    it("excludes .git and node_modules via ignoreRules", async () => {
        const results = await walk({
            cwd: fixtureDir,
            ignoreRules: [["**/.git/**", "**/node_modules/**"]],
        });
        expect(rel(results)).toEqual(["src/main.ts"]);
    });

    it("includes everything when ignoreRules is empty", async () => {
        const results = await walk({ cwd: fixtureDir });
        const r = rel(results);
        expect(r).toContain("src/main.ts");
        expect(r).toContain(".git/HEAD");
        expect(r).toContain("node_modules/some-dep/index.js");
    });
});

describe("walk - ignoreRules with a glob that starts above cwd", () => {
    const root = path.join(__dirname, "fixtures", "above-cwd");
    beforeAll(async () => {
        await rm(root, { recursive: true, force: true });
        await mkdir(path.join(root, "app", "src"), { recursive: true });
        await mkdir(path.join(root, "app", ".git"), { recursive: true });
        await mkdir(path.join(root, "app", "sub"), { recursive: true });
        await writeFile(path.join(root, "app", "src", "main.ts"), "");
        await writeFile(path.join(root, "app", "src", "main.js"), "");
        await writeFile(path.join(root, "app", ".git", "HEAD"), "");
        await writeFile(path.join(root, "app", "sub", ".gitignore"), "*.js\n");
        await writeFile(path.join(root, "app", "sub", "a.js"), "");
        await writeFile(path.join(root, "app", "sub", "a.md"), "");
    });
    afterAll(async () => {
        await rm(root, { recursive: true, force: true });
    });

    it("applies the rules of cwd when the walk reaches cwd", async () => {
        const cwd = path.join(root, "app");
        const results = await walk({
            cwd,
            patterns: ["../*/**"],
            ignoreFileNames: [".gitignore"],
            ignoreRules: [["**/.git"], ["*.ts"]],
            dot: true,
        });
        expect(results.map((p) => path.relative(root, p).replaceAll("\\", "/")).sort()).toEqual([
            "app/src/main.js",
            "app/sub/.gitignore",
            "app/sub/a.md",
        ]);
    });
});
