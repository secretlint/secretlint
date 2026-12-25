import assert from "node:assert";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { SecretLintEngineResult } from "@secretlint/node";
import { lintAndMaskFiles } from "../src/masked-content.js";

describe("lintAndMaskFiles", () => {
    let dir: string;
    beforeEach(() => {
        dir = fs.mkdtempSync(path.join(os.tmpdir(), "secretlint-masked-content-"));
    });
    afterEach(() => {
        fs.rmSync(dir, { recursive: true, force: true });
    });
    const createFiles = () => {
        const filePathList = [path.join(dir, "a.txt"), path.join(dir, "b.txt")];
        filePathList.forEach((filePath) => fs.writeFileSync(filePath, "a SECRET\n"));
        const result: SecretLintEngineResult = {
            ok: false,
            output: "",
            results: filePathList.map((filePath) => ({
                filePath,
                sourceContentType: "text" as const,
                messages: [{ range: [2, 8] }] as unknown as SecretLintEngineResult["results"][number]["messages"],
            })),
        };
        return { filePathList, result };
    };
    it("joins the masked contents in the order of the files", async () => {
        const { filePathList, result } = createFiles();
        const { maskedContent } = await lintAndMaskFiles(filePathList, async () => result);
        assert.strictEqual(Buffer.from(maskedContent).toString(), "a ******\na ******\n");
    });
    it("throws if a file is changed during the lint", async () => {
        const { filePathList, result } = createFiles();
        await assert.rejects(
            lintAndMaskFiles(filePathList, async () => {
                fs.writeFileSync(filePathList[1] as string, "new line\na SECRET\n");
                return result;
            }),
            /The file was changed during the lint, and nothing is written: .*b\.txt/,
        );
    });
});
