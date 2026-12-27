import { blood } from "./blood.js";
export const searchFiles = async (
    patterns: string[],
    o: { cwd: string; ignoreFilePath?: string; noGlob?: boolean; respectGitignore?: boolean },
) => {
    const args = [
        "--format=json",
        `--cwd=${o.cwd}`,
        '--secretlintrcJSON={"rules":[]}',
        ...(o.ignoreFilePath ? [`--secretlintignore=${o.ignoreFilePath}`] : []),
        ...(o.noGlob ? ["--no-glob"] : []),
        ...(o.respectGitignore === false ? ["--no-gitignore"] : []),
    ];
    try {
        const r = blood([...args, "--", ...patterns], process.cwd());
        if (r.stderr) console.warn(r.stderr);
        return { ok: true, items: (JSON.parse(r.stdout) as { filePath: string }[]).map((x) => x.filePath) };
    } catch (error) {
        if ((error as Error).message === "Not found target files") return { ok: false, items: [] as string[] };
        throw error;
    }
};
