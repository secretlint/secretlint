// Config files, config search, options and errors
import { compare } from "./cli.mjs";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
let n = 0,
    ok = 0;
const t = (...a) => {
    n++;
    if (compare(...a)) ok++;
};
const root = fs.mkdtempSync(path.join(os.tmpdir(), "cli2-"));
let k = 0;
const T =
    "token=ghp_" + "pTcLimRGdyP5a3m4dcnYQCBhNQzdYj2CUaNM\nurl=https://user:" + "passw0rdabc@example.com/ 日本😀\n";
const dir = (files) => {
    const d = path.join(root, "d" + k++);
    fs.mkdirSync(d);
    for (const [f, c] of Object.entries({ "a.txt": T, ...files })) {
        const p = path.join(d, f);
        fs.mkdirSync(path.dirname(p), { recursive: true });
        if (c !== null) fs.writeFileSync(p, c);
    }
    return d;
};
const P = "@secretlint/secretlint-rule-preset-recommend",
    A = ["--format=json", "**/*.txt"];
const cfg = (o) => JSON.stringify(o, null, 1);
// invalid and valid values as config
const values = [
    null,
    [],
    {},
    1,
    0,
    "x",
    "",
    true,
    false,
    { rules: 1 },
    { rules: {} },
    { rules: null },
    { rules: [] },
    { rules: [null] },
    { rules: [1] },
    { rules: ["a"] },
    { rules: [true] },
    { rules: [[]] },
    { rules: [{}] },
    { rules: [{ id: 1 }] },
    { rules: [{ id: null }] },
    { rules: [{ id: {} }] },
    { rules: [{ id: [1, [2, null]] }] },
    { rules: [{ id: P }] },
    { rules: [{ id: "@secretlint/preset-recommend" }] },
    { rules: [{ id: "@secretlint/basicauth" }] },
    { rules: [{ id: "basicauth" }] },
    { rules: [{ id: "x" }, { id: "@a/b" }, { id: P }] },
    { rules: [{ id: P, options: 1 }] },
    { rules: [{ id: P, options: null }] },
    { rules: [{ id: P, options: [] }] },
    { rules: [{ id: P, disabled: 1 }] },
    { rules: [{ id: P, disabled: true }] },
    { rules: [{ id: P, disabled: null }] },
    { rules: [{ id: P, rules: 1 }] },
    { rules: [{ id: P, rules: null }] },
    { rules: [{ id: P, rules: [] }] },
    { rules: [{ id: P, rules: [1] }] },
    { rules: [{ id: P, rules: [{}] }] },
    { rules: [{ id: P, rules: [{ id: 1 }] }] },
    { rules: [{ id: P, rules: [{ id: "zz" }] }] },
    { rules: [{ id: P, rules: [{ id: "zz", severity: "error", options: { a: [1, {}] }, x: 1 }] }] },
    { rules: [{ id: P, rules: [{ id: "@secretlint/basicauth" }] }] },
    { rules: [{ id: P, rules: [{ id: "@secretlint/secretlint-rule-basicauth", severity: "warning" }] }] },
    {
        rules: [
            {
                id: P,
                rules: [
                    { id: "@secretlint/secretlint-rule-basicauth", severity: "info" },
                    { id: "@secretlint/secretlint-rule-github", disabled: true },
                ],
            },
        ],
    },
    { rules: [{ id: P, rules: [{ id: "@secretlint/secretlint-rule-basicauth", severity: "foo" }] }] },
    { rules: [{ id: P, rules: [{ id: "@secretlint/secretlint-rule-basicauth", allowMessageIds: ["BasicAuth"] }] }] },
    { rules: [{ id: P, rules: [{ id: "@secretlint/secretlint-rule-basicauth", allowMessageIds: ["Nope"] }] }] },
    { rules: [{ id: P, rules: [], allowMessageIds: ["x"] }] },
    { rules: [{ id: P, rules: [], severity: "error" }] },
    { rules: [{ id: P, rules: [], severity: "error", allowMessageIds: 1 }] },
    { rules: [{ id: P, allowMessageIds: ["x"] }] },
    { rules: [{ id: P, severity: "warning" }] },
    { rules: [{ id: "@secretlint/secretlint-rule-basicauth", severity: "warning" }] },
    { rules: [{ id: "@secretlint/secretlint-rule-basicauth", severity: "info" }] },
    { rules: [{ id: "@secretlint/secretlint-rule-basicauth", severity: 1 }] },
    { rules: [{ id: "@secretlint/secretlint-rule-basicauth", severity: "bad" }] },
    { rules: [{ id: "@secretlint/secretlint-rule-basicauth", allowMessageIds: ["BasicAuth"] }] },
    { rules: [{ id: "@secretlint/secretlint-rule-basicauth", allowMessageIds: ["Nope", "BasicAuth", "Z"] }] },
    { rules: [{ id: "@secretlint/secretlint-rule-basicauth", allowMessageIds: "x" }] },
    { rules: [{ id: "@secretlint/secretlint-rule-basicauth", allowMessageIds: [1] }] },
    { rules: [{ id: "@secretlint/secretlint-rule-basicauth", allowMessageIds: [] }] },
    { rules: [{ id: "@secretlint/secretlint-rule-basicauth" }, { id: "@secretlint/secretlint-rule-basicauth" }] },
    { rules: [{ id: P }, { id: "@secretlint/secretlint-rule-basicauth" }] },
    { rules: [{ id: P }], sharedOptions: 1 },
    { rules: [{ id: P }], sharedOptions: {} },
    { rules: [{ id: P }], sharedOptions: [] },
    { rules: [], sharedOptions: 1 },
    { rules: [{ id: 1 }, { id: 2 }], sharedOptions: null },
    { rules: [{ id: "@secretlint/secretlint-rule-basicauth", options: { allows: ["/passw0rd/"] } }] },
    { rules: [{ id: "@secretlint/secretlint-rule-basicauth", options: { allows: ["/(/"] } }] },
    {
        rules: [
            {
                id: "@secretlint/secretlint-rule-pattern",
                options: { patterns: [{ name: "n", patterns: ["/tok(?<x>en)/"] }] },
            },
        ],
    },
    { rules: [{ id: "@secretlint/secretlint-rule-pattern", options: { patterns: [{ name: "n" }] } }] },
    {
        rules: [
            { id: "@secretlint/secretlint-rule-pattern", options: { patterns: [{ name: "n", patterns: ["/(/"] }] } },
        ],
    },
    { rules: [{ id: "@secretlint/secretlint-rule-aws", options: { enableIDScanRule: 1 } }] },
    { rules: [{ id: "@secretlint/secretlint-rule-filter-comments" }, { id: P }] },
];
const part = +process.argv[2] || 0,
    parts = +process.argv[3] || 1;
const mine = (i) => i % parts === part;
values.forEach((v, i) => {
    if (!mine(i)) return;
    t("json" + i + " " + cfg(v).replace(/\s+/g, ""), A, { cwd: dir({ ".secretlintrc.json": cfg(v) }) });
    t("opt" + i, ["--secretlintrcJSON=" + cfg(v), ...A], { cwd: dir({}) });
});
const Y = `rules:\n  - id: "${P}"\n    rules:\n      - id: "@secretlint/secretlint-rule-basicauth"\n        severity: warning\n`,
    J = cfg({ rules: [{ id: P }] }),
    E = cfg({ rules: [] });
const sets = [
    {},
    { ".secretlintrc": Y },
    { ".secretlintrc": J },
    { ".secretlintrc": "{ broken" },
    { ".secretlintrc": "a: [1" },
    { ".secretlintrc": "" },
    { ".secretlintrc": "null" },
    { ".secretlintrc.json": "" },
    { ".secretlintrc.json": "{,}" },
    { ".secretlintrc.json": "// c\n" + J },
    { ".secretlintrc.json": "null", ".secretlintrc.yaml": Y },
    { ".secretlintrc.yaml": Y },
    { ".secretlintrc.yml": Y },
    { ".secretlintrc.yaml": "" },
    { ".secretlintrc.yaml": "a: [1" },
    { ".secretlintrc.yaml": Y + "---\n" + Y },
    { ".secretlintrc.yaml": Y, ".secretlintrc.json": E },
    { ".secretlintrc.yml": E, ".secretlintrc": J },
    { "package.json": "{}" },
    { "package.json": cfg({ secretlint: { rules: [{ id: "@secretlint/basicauth" }] } }) },
    { "package.json": cfg({ secretlint: { rules: [] } }) },
    { "package.json": "{ broken" },
    { "package.json": "null" },
    { "package.json": cfg({ secretlint: 0 }) },
    { "package.json": cfg({ secretlint: "x" }) },
    { ".secretlintrc.json": null },
    { ".secretlintrc": "{ broken", "package.json": cfg({ secretlint: { rules: [{ id: "@secretlint/basicauth" }] } }) },
    { "sub/x.txt": T, ".secretlintrc.json": E },
];
sets.forEach((s, i) => {
    if (!mine(i)) return;
    const d = dir({ ...s, "sub/b.txt": T });
    t("set" + i + " " + Object.keys(s), A, { cwd: d });
    t("sub" + i, A, { cwd: path.join(d, "sub") });
    t("cwd" + i, ["--cwd=" + d, ...A], { cwd: root });
    for (const f of Object.keys(s)) {
        t("rc" + i, ["--secretlintrc=" + f, ...A], { cwd: d });
        t("rcmask" + i, ["--secretlintrc=" + f, "--format=mask-result", "a.txt"], { cwd: d });
        t("rcsty" + i, ["--secretlintrc=" + f, "a.txt"], { cwd: d });
    }
});
if (part === 0) {
    const d = dir({
        "sub/b.txt": T,
        "bin.dat": "\0abc",
        "c.txt": "clean\n",
        "bom.txt": "\ufeff" + T,
        "bad.txt": Buffer.concat([Buffer.from([0x83, 0x41]), Buffer.from(T)]),
        "empty.txt": "",
        "node_modules/x/a.txt": T,
        ".git/a.txt": T,
        ".secretlintignore": "c.txt\nsub/\n",
        ig: "a.txt\r\n!sub\r\n",
        "-dash.txt": T,
        "[x].txt": T,
    });
    fs.symlinkSync("a.txt", path.join(d, "link.txt"));
    fs.symlinkSync("none", path.join(d, "dead.txt"));
    fs.symlinkSync("sub", path.join(d, "dlink"));
    const F = [
        "checkstyle",
        "compact",
        "github",
        "jslint-xml",
        "junit",
        "pretty-error",
        "stylish",
        "tap",
        "unix",
        "json",
        "mask-result",
        "table",
    ];
    for (const f of F) {
        t("in " + f, ["--format", f, "--stdinFileName=a.txt"], { cwd: d, input: "\ufeff" + T });
        t("in2 " + f, ["--format=" + f, "--stdinFileName=nofile.txt"], {
            cwd: d,
            input: Buffer.concat([Buffer.from([0x83, 0x41]), Buffer.from(T)]),
        });
        t("all " + f, ["--format=" + f, "*.txt"], { cwd: d });
        t("one " + f, ["--format=" + f, "empty.txt"], { cwd: d });
        t("bin " + f, ["--format=" + f, "bin.dat"], { cwd: d });
    }
    for (const a of [
        [],
        ["--help"],
        ["--version"],
        ["--helpx"],
        ["--format"],
        ["--format=", "a.txt"],
        ["--format", "--color", "a.txt"],
        ["--format=nope", "a.txt"],
        ["--no-format", "a.txt"],
        ["-h"],
        ["-abc"],
        ["--init=1"],
        ["--no-init", "a.txt"],
        ["--no-config", "a.txt"],
        ["--no-no-config", "a.txt"],
        ["--no-help=1", "a.txt"],
        ["--", "-dash.txt"],
        ["./-dash.txt"],
        ["-"],
        ["nofile"],
        ["nofile/**"],
        ["link.txt"],
        ["dead.txt"],
        ["dlink"],
        ["dlink/b.txt"],
        ["dlink/**"],
        ["*link*"],
        ["node_modules/x/a.txt"],
        ["node_modules"],
        ["node_modules/none"],
        [".git/a.txt"],
        [".git"],
        ["c.txt"],
        ["sub"],
        ["sub/b.txt"],
        ["./sub/../a.txt"],
        ["../" + path.basename(d) + "/a.txt"],
        [path.join(d, "a.txt")],
        ["a.txt", "a.txt", "!a.txt"],
        ["!a.txt"],
        ["*.txt", "!bom.txt"],
        ["[x].txt"],
        ["--no-glob", "[x].txt"],
        ["--no-glob", "*.txt"],
        ["{a,b"],
        ["a.txt/x"],
        [".secretlintignore"],
        ["--secretlintignore=ig", "**/*"],
        ["--secretlintignore=none", "a.txt"],
        ["--secretlintignore=sub", "a.txt"],
        ["--secretlintignore=", "a.txt"],
        ["--locale=ja", "a.txt"],
        ["--locale=ja-JP", "a.txt"],
        ["--locale=fr", "a.txt"],
        ["--no-maskSecrets", "a.txt"],
        ["--maskSecrets", "a.txt"],
        ["--stdinFileName=", "a.txt"],
        ["--secretlintrc=", "a.txt"],
        ["--secretlintrcJSON=", "a.txt"],
        ["--secretlintrcJSON={", "a.txt"],
        ["--secretlintrc=none", "a.txt"],
        ["--secretlintrc=/none/x.json", "a.txt"],
        ["--output=/none/x", "a.txt"],
        ["--timeout=1", "a.txt"],
        ["--diff", "a.txt"],
        ["--$schema", "a.txt"],
        ["--cwd=sub", "b.txt"],
        ["--cwd=none", "b.txt"],
        [""],
        ["."],
        ["/" + "none"],
        ["**/*.none"],
        ["a.txt", "none.txt"],
        ["--extension=x", "a.txt"],
        ["--watch-ignore=x", "a.txt"],
        ["--format=json", "--format=unix", "a.txt"],
        ["--color", "--no-color", "a.txt"],
    ])
        t("args", a, { cwd: d });
    for (const f of ["json", "mask-result", "stylish"])
        for (const o of ["a.txt", "bom.txt", "bad.txt", "none"]) {
            const files = o === "none" ? ["a.txt", "bad.txt"] : [o];
            const get = (which) => {
                const x = dir({
                    "bom.txt": "\ufeff" + T,
                    "bad.txt": Buffer.concat([Buffer.from([0x83, 0x41]), Buffer.from(T)]),
                });
                const r = which(["--format=" + f, "--output=out", "--no-color", ...files], { cwd: x });
                return JSON.stringify([
                    r.code,
                    r.out,
                    r.err,
                    fs.existsSync(path.join(x, "out"))
                        ? fs.readFileSync(path.join(x, "out"), "latin1").replaceAll(x, "D")
                        : null,
                ]);
            };
            const { run, JS, BL } = await import("./cli.mjs");
            n++;
            const a = get((g, h) => run(JS, g, h)),
                b = get((g, h) => run(BL, g, h));
            if (a === b) ok++;
            else console.log("DIFF output", f, o, "\n", a.slice(0, 400), "\n", b.slice(0, 400));
        }
    for (const p of [
        {},
        { dependencies: { "@secretlint/secretlint-rule-preset-canary": "1", "secretlint-rule-z": "1" } },
        {
            dependencies: { "@secretlint/secretlint-rule-aws": "1", "@x/secretlint-rule-b": "1" },
            devDependencies: {
                "secretlint-rule-z": "1",
                "@secretlint/secretlint-rule-preset-recommend": "1",
                "@secretlint/secretlint-rule-easypost": "1",
            },
        },
        null,
        [],
        1,
    ]) {
        const { run, JS, BL } = await import("./cli.mjs");
        const get = (c) => {
            const x = dir({ "package.json": JSON.stringify(p) });
            const r = run(c, ["--init"], { cwd: x });
            return JSON.stringify([
                r,
                fs.existsSync(path.join(x, ".secretlintrc.json"))
                    ? fs.readFileSync(path.join(x, ".secretlintrc.json"), "utf8")
                    : null,
            ]).replaceAll(x, "D");
        };
        n++;
        const a = get(JS),
            b = get(BL);
        if (a === b) ok++;
        else console.log("DIFF init", a, "\n", b);
    }
}
fs.rmSync(root, { recursive: true });
console.log(ok, "/", n);
