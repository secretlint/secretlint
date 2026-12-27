// Colors and links on a terminal, for many environments
import { spawnSync } from "node:child_process";
const JS = "node /tmp/ref/packages/secretlint/bin/secretlint.js",
    BL = "/tmp/w/sl2";
const envs = [
    {},
    { TERM: "xterm" },
    { TERM: "dumb" },
    { TERM: "xterm-256color", COLORTERM: "truecolor" },
    { TERM: "alacritty" },
    { TERM: "xterm-kitty" },
    { TERM: "foo" },
    { TERM: "con80x25" },
    { TERM: "rxvt-unicode-24bit" },
    { NO_COLOR: "1", TERM: "xterm" },
    { NODE_DISABLE_COLORS: "1", TERM: "xterm" },
    { FORCE_COLOR: "0", TERM: "xterm" },
    { FORCE_COLOR: "1" },
    { FORCE_COLOR: "" },
    { FORCE_COLOR: "false" },
    { FORCE_COLOR: "3" },
    { CI: "1", TERM: "foo" },
    { CI: "1", GITHUB_ACTIONS: "1" },
    { CI: "", TERM: "foo" },
    { CI_NAME: "codeship", CI: "1" },
    { TMUX: "1" },
    { TEAMCITY_VERSION: "9.1.2" },
    { TEAMCITY_VERSION: "9.0.2" },
    { TEAMCITY_VERSION: "10.1" },
    { TERM_PROGRAM: "iTerm.app", TERM_PROGRAM_VERSION: "3.1.0" },
    { TERM_PROGRAM: "iTerm.app", TERM_PROGRAM_VERSION: "3.0.9" },
    { TERM_PROGRAM: "WezTerm", TERM_PROGRAM_VERSION: "20200620-1" },
    { TERM_PROGRAM: "WezTerm", TERM_PROGRAM_VERSION: "0-unstable-2020-01-01" },
    { TERM_PROGRAM: "vscode", TERM_PROGRAM_VERSION: "1.72.0" },
    { TERM_PROGRAM: "vscode", TERM_PROGRAM_VERSION: "1.71.0" },
    { TERM_PROGRAM: "vscode", TERM_PROGRAM_VERSION: "1.1", CURSOR_TRACE_ID: "x" },
    { TERM_PROGRAM: "ghostty" },
    { TERM_PROGRAM: "zed" },
    { TERM_PROGRAM: "Apple_Terminal" },
    { VTE_VERSION: "0.50.0" },
    { VTE_VERSION: "0.51.0" },
    { VTE_VERSION: "5202" },
    { VTE_VERSION: "4902" },
    { WT_SESSION: "1" },
    { WT_SESSION: "1", TERM: "dumb" },
    { NETLIFY: "1" },
    { FORCE_HYPERLINK: "1" },
    { FORCE_HYPERLINK: "0", TERM: "alacritty" },
    { FORCE_HYPERLINK: "true" },
];
let n = 0,
    ok = 0;
for (const env of envs)
    for (const f of ["stylish", "table"])
        for (const tty of [1, 0]) {
            const a = f === "table" && !tty ? "--no-color" : "";
            const go = (c) => {
                const cmd = `${c} --format=${f} ${a} /tmp/fix/aws/**/input.txt`;
                const e = { PATH: process.env.PATH, HOME: process.env.HOME, ...env };
                const r = tty
                    ? spawnSync("script", ["-qec", cmd, "/dev/null"], { env: e })
                    : spawnSync("sh", ["-c", cmd], { env: e });
                return r.stdout.toString();
            };
            const x = go(JS),
                y = go(BL);
            n++;
            if (x === y) ok++;
            else
                console.log(
                    "DIFF",
                    JSON.stringify(env),
                    f,
                    tty,
                    JSON.stringify(x.slice(0, 250)),
                    JSON.stringify(y.slice(0, 250)),
                );
        }
console.log(ok, "/", n);
