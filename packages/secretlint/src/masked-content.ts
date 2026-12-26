import fs from "node:fs";
import { applyMask, type SecretLintEngineResult } from "@secretlint/node";

/**
 * Lint the files, and return their contents with the reported values masked, joined in the order of the files.
 *
 * The lint result has only the positions of the values, so a mask is right only for the content that was linted.
 * The files are read before the lint and compared with the files after it.
 * If a file was changed in between, it throws, so the caller writes nothing.
 */
export const lintAndMaskFiles = async (
    filePathList: string[],
    lint: () => Promise<SecretLintEngineResult>,
): Promise<SecretLintEngineResult & { maskedContent: Uint8Array }> => {
    const contents = filePathList.map((filePath) => fs.readFileSync(filePath));
    const result = await lint();
    const maskedContents = result.results.map(({ messages }, index) => {
        const filePath = filePathList[index] as string;
        const content = contents[index] as Buffer;
        if (!fs.readFileSync(filePath).equals(content)) {
            throw new Error(
                `--format=mask-result: The file was changed during the lint, and nothing is written: ${filePath}`,
            );
        }
        return applyMask(content, messages);
    });
    return { ...result, maskedContent: Buffer.concat(maskedContents) };
};
