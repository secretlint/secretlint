import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { expect, it, vi } from "vitest";
import { toDisplayPath, walkSync } from "../src/index.js";

// A file system that does not give the types of the entries: Node.js calls lstat for each name as a string,
// and it throws for a name that is not valid UTF-8
vi.mock("node:fs", async (importOriginal) => {
    const original = await importOriginal<typeof import("node:fs")>();
    return {
        ...original,
        readdirSync: (directory: string | Buffer, options: { withFileTypes?: boolean }) => {
            const entries = original.readdirSync(directory, options as { withFileTypes: true });
            if (options.withFileTypes) {
                if (typeof directory !== "string") throw new TypeError("ERR_INVALID_ARG_TYPE");
                for (const entry of entries) original.lstatSync(path.join(directory, entry.name));
            }
            return entries;
        },
    };
});

it.skipIf(process.platform !== "linux")("walks a directory whose typed listing fails for a name", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "walker-type-"));
    try {
        fs.mkdirSync(path.join(root, "sub"));
        fs.mkdirSync(Buffer.concat([Buffer.from(`${root}/`), Buffer.from("d\xE9", "latin1")]));
        for (const name of ["caf\xE9.txt", "d\xE9/a.txt", "ok.txt", "sub/a.txt"]) {
            fs.writeFileSync(Buffer.concat([Buffer.from(`${root}/`), Buffer.from(name, "latin1")]), "");
        }
        const files = walkSync({ cwd: root, patterns: ["**/*"] }).map((file) =>
            toDisplayPath(file).slice(root.length + 1),
        );
        expect(files.sort()).toEqual(["caf\\xE9.txt", "d\\xE9/a.txt", "ok.txt", "sub/a.txt"]);
        expect(walkSync({ cwd: path.join(root, "not-found") })).toEqual([]);
    } finally {
        fs.rmSync(root, { recursive: true, force: true });
    }
});
