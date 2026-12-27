// Runs the Blood build in place of secretlint for the tests
import { spawnSync } from "node:child_process";
export const toArgs = (flags: Record<string, unknown>) =>
    Object.entries(flags).flatMap(([k, v]) =>
        v === undefined
            ? []
            : v === true
              ? [`--${k}`]
              : v === false
                ? [`--no-${k}`]
                : [`--${k}=${String(v as string)}`],
    );
export const blood = (args: string[], cwd: string, input = "") => {
    const r = spawnSync(process.env.BLOOD ?? "/tmp/w/sl2", args, { cwd, input, encoding: "utf8", maxBuffer: 1 << 30 });
    if (r.status === 2) {
        const message = r.stderr.replace(/^Error: /, "").replace(/\n$/, "");
        throw / in JSON at |JSON input|JSON\.parse/.test(message) || message.startsWith("Expected ")
            ? new SyntaxError(message)
            : new Error(message);
    }
    return { status: r.status as number, stdout: r.stdout.replace(/\n$/, ""), stderr: r.stderr.replace(/\n$/, "") };
};
