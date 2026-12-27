// Runs the same command with secretlint (Node.js, the commit under test) and with the Blood build, and compares the output.
import { spawnSync } from "node:child_process";
export const JS = ["node", "/tmp/ref/packages/secretlint/bin/secretlint.js"],
    BL = [process.env.BL ?? "/tmp/w/sl2"];
const head = (s) => {
    // the message of the error that Node.js prints with a stack
    const t = s
        .replace(/^YAMLException: /, "Error: ")
        .replace(/^\w*Error: /, "Error: ")
        .replace(/^\w*Error \[\w+\]: /, "Error: ");
    const i = t.search(/\n    at /);
    return (i < 0 ? t : t.slice(0, i)).trim();
};
export const run = (cmd, args, { cwd, input, env } = {}) => {
    const r = spawnSync(cmd[0], [...cmd.slice(1), ...args], {
        cwd,
        input: input ?? "",
        env: { ...process.env, ...env },
        maxBuffer: 1 << 30,
        encoding: "latin1",
        timeout: 240000,
    });
    return { code: r.status, out: r.stdout, err: head(r.stderr) };
};
export const compare = (name, args, o = {}) => {
    const a = run(JS, args, o),
        b = run(BL, args, o);
    if (
        /^\/.*\n[^]*\nSyntaxError: /.test(a.err) &&
        b.err.includes("JavaScript and TypeScript config files are not supported")
    )
        a.err = b.err;
    const ok = a.code === b.code && a.out === b.out && (o.looseError ? !!a.err === !!b.err : a.err === b.err);
    if (!ok) {
        let i = 0;
        while (i < a.out.length && a.out[i] === b.out[i]) i++;
        console.log(`DIFF ${name} [${args.join(" ")}] exit ${a.code}/${b.code} out ${a.out.length}/${b.out.length}`);
        if (a.out !== b.out)
            console.log(
                "  JS   ",
                JSON.stringify(a.out.slice(Math.max(0, i - 80), i + 160)),
                "\n  Blood",
                JSON.stringify(b.out.slice(Math.max(0, i - 80), i + 160)),
            );
        if (a.err !== b.err)
            console.log(
                "  JS err   ",
                JSON.stringify(a.err.slice(0, 600)),
                "\n  Blood err",
                JSON.stringify(b.err.slice(0, 600)),
            );
    }
    return ok;
};
