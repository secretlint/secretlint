import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
const { walkSync } = await import("/tmp/w/15.4.0/node_modules/@secretlint/walker/module/walk.js");
let s = +process.argv[2];
const R = (n) => ((s = (Math.imul(s, 1103515245) + 12345) >>> 0) >>> 8) % n;
const pick = (a) => a[R(a.length)];
const TREES = +process.argv[3],
    PER = 25,
    root = "/tmp/wk" + process.argv[2];
fs.rmSync(root, { recursive: true, force: true });
const D = ["a", "b", "src", "lib", ".git", "node_modules", ".cfg", "Build", "a-b", "é", "[id]", "(x)", "..x"],
    F = [
        "a.js",
        "b.ts",
        "c.txt",
        ".env",
        "README.md",
        "x.log",
        "y.LOG",
        "a",
        "a.tar.gz",
        "é.js",
        ".secretlintrc.json",
        ".SecretlintIgnore",
        "!x",
        "[a].js",
        "a b",
        "z\\.q",
    ];
const L = [
    "*.log",
    "/a",
    "a/",
    "a/b",
    "**/b",
    "a/**",
    "a/**/b",
    "!a.js",
    "!b",
    "*.js",
    "src/*.ts",
    "/src/**",
    "!/src/lib",
    "lib/",
    "[ab].*",
    "*.tar.gz",
    "#x",
    "",
    "  ",
    "é*",
    "x.log ",
    "\\!x",
    "b\\ ",
    "**",
    "*",
    "!*/",
    "!*.js",
    ".env",
    "BUILD",
    "a/**/lib/*",
    "**/src/**/a",
    "a**b",
    "[!a]",
    "[a-",
    "[[:alpha:]].js",
    "/*/b",
    "a/*/",
    "**/a/b/",
    "?.js",
    "/lib/../a",
    "src/li?/",
    "\\a",
    "*\\",
    "a//b",
    "/",
    "!/",
];
const P = [
    "**/*",
    "**",
    "*",
    "*.js",
    "**/*.{js,ts}",
    "src/**",
    "{src,lib}/**",
    "a",
    "src",
    "a/b",
    "./a",
    "../t1/**",
    "../*/**/*.js",
    "!**/*.js",
    "!a/**",
    "!src",
    "{src,a}/../**/*.js",
    "**/a/**",
    ".cfg/**",
    "[id]/**",
    "(x)",
    "a/",
    "a/../b/**",
    "node_modules/**",
    "node_modules/a",
    "**/node_modules/**",
    "README.md",
    "{README.md,src}/**",
    "nothing",
    "x.log",
    "**/!(a).js",
    "ln/**",
    "ln",
    "ln2",
    "a.js",
    "src\\**",
    `/tmp/wk${process.argv[2]}/**/*.ts`,
    `//tmp/wk${process.argv[2]}/t0/*`,
    ".",
    "..",
    "",
    "{,src}/a",
    "**/*/",
    "!x",
    "!!x",
    "Build/**/*",
    "../t0/a.js",
    "é/**",
    "{a,b",
    "@(a|src)/**",
    "src/*",
    "*/*",
    ".git/**",
];
const cases = [],
    want = [],
    todo = [];
for (let t = 0; t < TREES; t++) {
    const base = `${root}/t${t}`;
    fs.mkdirSync(base, { recursive: true });
    const mk = (dir, depth) => {
        for (const f of F) if (R(3) === 0) fs.writeFileSync(path.join(dir, f), "");
        for (const n of [".gitignore", ".secretlintignore"])
            if (R(3) === 0)
                fs.writeFileSync(
                    path.join(dir, n),
                    (R(9) ? "" : "\ufeff") +
                        Array.from({ length: 1 + R(5) }, () => pick(L)).join(pick(["\n", "\n", "\r\n"])),
                );
        if (depth < 3)
            for (const d of D)
                if (R(depth + 2) === 0) {
                    const p = path.join(dir, d);
                    try {
                        fs.mkdirSync(p);
                        mk(p, depth + 1);
                    } catch {}
                }
    };
    mk(base, 0);
    if (R(2))
        try {
            fs.symlinkSync("src", base + "/ln");
        } catch {}
    if (R(2))
        try {
            fs.symlinkSync("a.js", base + "/ln2");
        } catch {}
    const dirs = [base];
    for (const e of fs.readdirSync(base, { recursive: true, withFileTypes: true }))
        if (e.isDirectory()) dirs.push(path.join(e.parentPath, e.name));
    for (let i = 0; i < PER; i++) {
        const cwd = R(3) ? base : pick(dirs),
            patterns = Array.from({ length: 1 + R(3) }, () => pick(P)),
            names = pick([[".secretlintignore", ".gitignore"], [".secretlintignore"], []]),
            rules = R(3) ? [] : Array.from({ length: 1 + R(3) }, () => pick(L)),
            noGlob = R(8) === 0,
            list = R(6) === 0;
        cases.push(JSON.stringify({ op: "walk", cwd, patterns, names, rules, noGlob, list }));
        todo.push(() => {
            try {
                want.push(
                    JSON.stringify(
                        walkSync({
                            cwd,
                            patterns,
                            ignoreFileNames: names,
                            ignoreRules: rules.length ? [rules] : [],
                            skipDirectoryNames: [".git", "node_modules"],
                            skipFileNames: [
                                ".secretlintrc",
                                ".secretlintrc.json",
                                ".secretlintrc.yaml",
                                ".secretlintrc.yml",
                                ".secretlintrc.js",
                                ".secretlintrc.cjs",
                                ".secretlintrc.ts",
                                ".secretlintignore",
                            ],
                            noGlob,
                            dot: true,
                            followSymlinks: false,
                            ignoreCase: true,
                            listSymlinks: list,
                        }),
                    ),
                );
            } catch (e) {
                want.push(JSON.stringify({ error: e.message }));
            }
        });
    }
}
for (const f of todo) f();
const run = () => {
    try {
        return execFileSync("/tmp/w/snap", {
            input: cases.join("\n") + "\n",
            maxBuffer: 1 << 30,
            stdio: ["pipe", "pipe", "pipe"],
        })
            .toString()
            .split("\n");
    } catch (e) {
        console.log(e.stderr.toString().slice(0, 900));
        process.exit(1);
    }
};
const out = run();
let bad = 0,
    files = 0,
    empty = 0;
cases.forEach((c, i) => {
    const w = want[i],
        n = w[0] === "[" ? JSON.parse(w).length : 0;
    files += n;
    if (!n) empty++;
    if (out[i] !== w && bad++ < 6) {
        let k = 0;
        while (k < w.length && w[k] === out[i][k]) k++;
        k = Math.max(0, k - 90);
        console.log(c, "\n  got ", out[i].slice(k, k + 260), "\n  want", w.slice(k, k + 260));
    }
});
console.log("differences", bad, "of", cases.length, "files", files, "empty", empty);
