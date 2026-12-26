import fs from "node:fs";
import { readdir } from "node:fs/promises";
import path from "node:path";

export type runConfigCreatorOptions = {
    cwd: string;
};
const existingConfigError = () => ({
    exitStatus: 1,
    stdout: null,
    stderr: new Error("secretlint config file is already existed."),
});
export const runConfigCreator = async (
    options: runConfigCreatorOptions,
): Promise<{ exitStatus: number; stdout: string | null; stderr: Error | null }> => {
    // Match top-level entries only; the previous `globby('.secretlintrc*', { cwd })`
    // was non-recursive, so `secretlint --init` shouldn't fail just because a nested
    // package below cwd already has its own config.
    const entries = await readdir(options.cwd);
    const existingConfigFiles = entries.filter((name) => name.startsWith(".secretlintrc"));
    if (existingConfigFiles.length > 0) {
        return existingConfigError();
    }
    const configFilePath = path.join(options.cwd, ".secretlintrc.json");
    // Throw an error if package.json is not found or it is invalid JSON
    const pkg = JSON.parse(fs.readFileSync(path.join(options.cwd, "package.json"), "utf-8"));
    // It loads all built-in rules, so it is imported only for `--init`
    const { createConfig } = await import("@secretlint/config-creator");
    const configDescriptor = createConfig({ packageJSON: pkg });
    try {
        // "wx" fails if the file is created between the check above and this write
        fs.writeFileSync(configFilePath, JSON.stringify(configDescriptor, null, 2) + "\n", {
            encoding: "utf-8",
            flag: "wx",
        });
    } catch (error) {
        if ((error as NodeJS.ErrnoException).code === "EEXIST") {
            return existingConfigError();
        }
        throw error;
    }
    return {
        exitStatus: 0,
        stdout: `Create ${configFilePath}`,
        stderr: null,
    };
};
