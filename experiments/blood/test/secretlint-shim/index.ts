import { blood } from "./blood.js";
export const runSecretLint = async ({ cliOptions, engineOptions }: any) => {
    const r = blood(
        [`--format=${engineOptions.formatter}`, "--no-color", `--stdinFileName=${cliOptions.stdinFileName}`],
        cliOptions.cwd,
        cliOptions.stdinContent,
    );
    return { exitStatus: r.status, stdout: r.stdout, stderr: null };
};
