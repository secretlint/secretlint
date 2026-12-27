import { blood, toArgs } from "./blood.js";
export const cli = {
    input: [] as string[],
    flags: {
        format: "stylish",
        color: true,
        terminalLink: true,
        maskSecrets: true,
        glob: true,
        gitignore: true,
        cwd: process.cwd(),
    } as Record<string, any>,
};
export const run = async (input: string[], flags: Record<string, any>) => {
    const r = blood([...toArgs(flags), "--", ...input], process.cwd());
    // a warning goes to stderr, and only an error of the command is in the result
    if (r.status !== 1 && r.stderr) console.warn(r.stderr);
    return {
        exitStatus: r.status,
        stdout: flags.output ? null : r.stdout,
        stderr: r.status === 1 && r.stderr ? new Error(r.stderr) : null,
    };
};
