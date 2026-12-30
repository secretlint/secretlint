import fs from "node:fs";
import path from "node:path";
import { createEngine, type SecretLintEngineOptions, type SecretLintEngineResult } from "@secretlint/node";
import { lintAndMaskFiles } from "./masked-content.js";
import { findPathsReadAsGlobs, searchFiles, searchFilesIterable } from "./search.js";
import { secretLintProfiler } from "@secretlint/profiler";

/**
 * Lint files
 */
export type SecretLintFileOptions = {
    cwd: string;
    filePathOrGlobList: string[];
    outputFilePath?: string;
    ignoreFilePath?: string;
    noGlob?: boolean;
    respectGitignore?: boolean;
};
/**
 * Lint text from stdin
 */
export type SecretLintStdinOptions = {
    cwd: string;
    stdinContent: string;
    stdinFileName: string;
    outputFilePath?: string;
    ignoreFilePath?: string;
};
export type SecretLintOptions = SecretLintFileOptions | SecretLintStdinOptions;
const lintFileOrText = async ({
    cliOptions,
    engineOptions,
}: {
    cliOptions: SecretLintOptions;
    engineOptions: SecretLintEngineOptions;
}): Promise<SecretLintEngineResult & { maskedContent?: Uint8Array }> => {
    const engine = await createEngine(engineOptions);
    if ("filePathOrGlobList" in cliOptions) {
        const searchOptions = {
            cwd: cliOptions.cwd,
            ignoreFilePath: cliOptions.ignoreFilePath,
            noGlob: cliOptions.noGlob,
            respectGitignore: cliOptions.respectGitignore,
        };
        const assertFound = (ok: boolean) => {
            if (ok) return;
            // An argument with glob characters is always a glob pattern, so the file of that name is not selected
            const paths = cliOptions.noGlob ? [] : findPathsReadAsGlobs(cliOptions.filePathOrGlobList, cliOptions.cwd);
            if (paths.length === 0) throw new Error("Not found target files");
            throw new Error(
                "Not found target files. These arguments are paths that exist, but they are read as glob patterns " +
                    `because they have glob characters: ${paths.map((item) => JSON.stringify(item)).join(", ")}. ` +
                    "Pass --no-glob to read every argument as a path.",
            );
        };
        // Masking in place: `secretlint "notes/[id].txt" --format=mask-result --output="notes/[id].txt"`.
        // The argument is a glob pattern, and it can select another file such as `notes/i.txt`.
        // Then the file of `--output` would be replaced by the content of that other file, so nothing is written
        const assertOutputFileIsSelected = (selectedFilePaths: string[]) => {
            const { outputFilePath, cwd, noGlob, filePathOrGlobList } = cliOptions;
            if (noGlob || outputFilePath === undefined) return;
            // The file of `--output` is written from the directory of the process, and the arguments are read from `cwd`
            const outputPath = path.resolve(outputFilePath);
            const isOutputFile = (filePath: string) => path.resolve(cwd, filePath) === outputPath;
            const argument = findPathsReadAsGlobs(filePathOrGlobList, cwd).find(isOutputFile);
            if (argument === undefined || selectedFilePaths.some(isOutputFile)) return;
            throw new Error(
                `--format=mask-result: The argument ${JSON.stringify(argument)} is the file of --output, but it is read ` +
                    "as a glob pattern because it has glob characters, and the pattern does not select that file. " +
                    "Nothing is written. Pass --no-glob to read every argument as a path.",
            );
        };
        secretLintProfiler.mark({ type: "secretlint>search-files::start" });
        // `output` is a string, so it can not keep the bytes of a file that is not valid UTF-8.
        // The file of `--output` can be the linted file, so write the masked bytes to it
        if (engineOptions.formatter === "mask-result" && cliOptions.outputFilePath !== undefined) {
            const { ok, items } = await searchFiles(cliOptions.filePathOrGlobList, searchOptions);
            secretLintProfiler.mark({ type: "secretlint>search-files::end" });
            assertFound(ok);
            assertOutputFileIsSelected(items);
            return lintAndMaskFiles(items, () => engine.executeOnFiles({ filePathList: items }));
        }
        // The engine starts to read the files while they are searched
        const { ok, items } = await searchFilesIterable(cliOptions.filePathOrGlobList, searchOptions);
        secretLintProfiler.mark({ type: "secretlint>search-files::end" });
        assertFound(ok);
        const itemsWithMark = function* () {
            // The engine sets up the rules before it iterates the files, and that is not a part of the search
            secretLintProfiler.mark({ type: "secretlint>search-files::start" });
            yield* items;
            secretLintProfiler.mark({ type: "secretlint>search-files::end" });
        };
        return engine.executeOnFiles({ filePathList: itemsWithMark() });
    } else if ("stdinFileName" in cliOptions) {
        return engine.executeOnContent({
            content: cliOptions.stdinContent,
            filePath: cliOptions.stdinFileName,
        });
    }
    throw new Error("Unexpected cliOptions", {
        cause: {
            cliOptions: cliOptions satisfies never,
        },
    });
};
export const runSecretLint = async ({
    cliOptions,
    engineOptions,
}: {
    cliOptions: SecretLintOptions;
    engineOptions: SecretLintEngineOptions;
}): Promise<{ exitStatus: number; stdout: string | null; stderr: Error | null }> => {
    const { ok, output, maskedContent } = await lintFileOrText({
        cliOptions,
        engineOptions,
    });
    // TODO: if has error, this should be stderr
    const outputFilePath = cliOptions.outputFilePath;
    if (outputFilePath !== undefined) {
        fs.writeFileSync(outputFilePath, maskedContent ?? output);
        // Return empty to console with exit code 0
        // because output is success
        return {
            exitStatus: 0,
            stdout: null,
            stderr: null,
        };
    }
    return {
        exitStatus: ok ? 0 : 1,
        stdout: output,
        stderr: null,
    };
};
