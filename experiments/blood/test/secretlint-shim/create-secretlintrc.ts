import { blood } from "./blood.js";
export const runConfigCreator = async ({ cwd }: { cwd: string }) => {
    const r = blood(["--init"], cwd);
    return { exitStatus: r.status, stdout: r.stdout || null, stderr: r.stderr ? new Error(r.stderr) : null };
};
