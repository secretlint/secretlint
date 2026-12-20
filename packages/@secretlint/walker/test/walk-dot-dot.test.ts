import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, realpathSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { walkSync } from "../src/index.js";

// A `..` in a glob is removed with the segment before it before the glob matches, as in Node.js.
// The directory to walk is read after that, so `docs/*/../**/*.md` walks `docs`.
describe("walk - `..` after a segment with glob characters", () => {
    let root: string;
    const files = ["docs/README.md", "docs/sub/a.md", "docs/sub/b.txt", "other/c.md"];
    beforeAll(() => {
        root = realpathSync(mkdtempSync(path.join(os.tmpdir(), "walker-dot-dot-")));
        for (const file of files) {
            mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
            writeFileSync(path.join(root, file), "");
        }
    });
    afterAll(() => {
        rmSync(root, { recursive: true, force: true });
    });
    const run = (pattern: string) =>
        walkSync({ cwd: root, patterns: [pattern] })
            .map((p) => path.relative(root, p).replaceAll("\\", "/"))
            .sort();

    it.each([
        "docs/*/../**/*.md",
        "docs/*/../*.md",
        "docs/sub/*/../../*.md",
        "docs/*/{..,sub}/*.md",
        "*/../docs/*.md",
        "docs/{sub,x}/../*.md",
        "docs/sub/../../docs/**",
    ])("selects the files that path.matchesGlob() matches: %s", (pattern) => {
        expect(run(pattern)).toEqual(files.filter((file) => path.matchesGlob(file, pattern)));
    });

    it.skipIf(process.platform === "win32")(
        "removes `..` after `//` and a glob from the root of the file system",
        () => {
            // /tmp/walker-dot-dot-xxx → //tmp/*/../walker-dot-dot-xxx/docs/*.md
            const [first, ...rest] = root.split("/").filter(Boolean) as [string, ...string[]];
            const pattern = `//${first}/*/../${rest.join("/")}/docs/*.md`;
            expect(run(pattern)).toEqual(["docs/README.md"]);
        },
    );
});
