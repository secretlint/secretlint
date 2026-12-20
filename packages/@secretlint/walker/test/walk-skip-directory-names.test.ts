import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, realpathSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { walkSync } from "../src/index.js";

// root/
//   app/                      <- cwd
//     a.js
//     node_modules/dep/b.js
//     src/node_modules/c.js
//     lib/Node_Modules/d.js
//   shared/
//     src/e.js
//     node_modules/dep/f.js
//     .git/g.js
let root: string;
const files = [
    "app/a.js",
    "app/node_modules/dep/b.js",
    "app/src/node_modules/c.js",
    "app/lib/Node_Modules/d.js",
    "shared/src/e.js",
    "shared/node_modules/dep/f.js",
    "shared/.git/g.js",
];
const run = (patterns: string[] | undefined, options: { ignoreCase?: boolean; cwd?: string } = {}) =>
    walkSync({
        cwd: options.cwd ?? path.join(root, "app"),
        patterns,
        skipDirectoryNames: [".git", "node_modules"],
        ignoreCase: options.ignoreCase,
        dot: true,
    })
        .map((p) => path.relative(root, p).replaceAll("\\", "/"))
        .sort();

describe("walk - skipDirectoryNames", () => {
    beforeAll(() => {
        root = realpathSync(mkdtempSync(path.join(os.tmpdir(), "walker-skip-directory-names-")));
        for (const file of files) {
            mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
            writeFileSync(path.join(root, file), "");
        }
    });
    afterAll(() => {
        rmSync(root, { recursive: true, force: true });
    });

    it("skips the directories at any depth below cwd", () => {
        expect(run(undefined)).toEqual(["app/a.js", "app/lib/Node_Modules/d.js"]);
        expect(run(["**/*.js"])).toEqual(["app/a.js", "app/lib/Node_Modules/d.js"]);
    });

    it("folds the names with ignoreCase", () => {
        expect(run(undefined, { ignoreCase: true })).toEqual(["app/a.js"]);
    });

    it("skips the directories outside cwd", () => {
        expect(run(["../shared/**/*.js"])).toEqual(["shared/src/e.js"]);
        expect(run(["../shared"])).toEqual(["shared/src/e.js"]);
        expect(run(["../*/**/*.js"])).toEqual(["app/a.js", "app/lib/Node_Modules/d.js", "shared/src/e.js"]);
    });

    it("skips a path given directly that is in such a directory, or is one", () => {
        expect(run(["node_modules/dep/b.js"])).toEqual([]);
        expect(run(["node_modules"])).toEqual([]);
        expect(run(["node_modules/**/*.js"])).toEqual([]);
        expect(run(["src/node_modules/c.js"])).toEqual([]);
        expect(run(["../shared/node_modules/dep/f.js", "../shared/.git/g.js"])).toEqual([]);
    });

    it("does not check the directories from cwd up", () => {
        const cwd = path.join(root, "app", "node_modules");
        expect(run(["**/*.js"], { cwd })).toEqual(["app/node_modules/dep/b.js"]);
        expect(run(["dep/b.js"], { cwd })).toEqual(["app/node_modules/dep/b.js"]);
    });

    it("ignoreRules matched from cwd do not reach outside cwd, unlike skipDirectoryNames", () => {
        const results = walkSync({
            cwd: path.join(root, "app"),
            patterns: ["../shared/**/*.js"],
            ignoreRules: [["**/node_modules"]],
            dot: true,
        })
            .map((p) => path.relative(root, p).replaceAll("\\", "/"))
            .sort();
        expect(results).toContain("shared/node_modules/dep/f.js");
    });
});

describe("walk - skipDirectoryNames on the way down to cwd", () => {
    it("does not skip the directories above cwd when a walk from above cwd comes down to it", () => {
        const dir = realpathSync(mkdtempSync(path.join(os.tmpdir(), "walker-skip-way-down-")));
        try {
            for (const file of [
                "project/src/app.js",
                "project/node_modules/pkg/index.js",
                "project/node_modules/other/x.js",
            ]) {
                mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
                writeFileSync(path.join(dir, file), "");
            }
            const cwd = path.join(dir, "project", "node_modules", "pkg");
            const results = walkSync({ cwd, patterns: ["../../**/*.js"], skipDirectoryNames: ["node_modules"] })
                .map((p) => path.relative(dir, p).replaceAll("\\", "/"))
                .sort();
            // `project/node_modules` is above cwd, so it is not checked, as for the path `../other/x.js`
            expect(results).toEqual([
                "project/node_modules/other/x.js",
                "project/node_modules/pkg/index.js",
                "project/src/app.js",
            ]);
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });
});
