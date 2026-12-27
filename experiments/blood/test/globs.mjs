import { execFileSync } from "node:child_process";
const base = "/tmp/w/15.4.0/node_modules/@secretlint/walker/module/";
const { compileGlobPattern } = await import(base + "glob-pattern.js");
let s = +process.argv[2];
const R = (n) => ((s = (Math.imul(s, 1103515245) + 12345) >>> 0) >>> 8) % n;
const pick = (a) => a[R(a.length)];
const G = [
    "*",
    "**",
    "?",
    "/",
    "/",
    ".",
    "a",
    "b",
    "env",
    "é",
    "[",
    "]",
    "{",
    "}",
    ",",
    "(",
    ")",
    "|",
    "!",
    "+",
    "@",
    "\\",
    "..",
    "1",
    "3",
    "-",
    "^",
    "$",
    ":",
    "[a-c]",
    "[!a]",
    "[^b]",
    "[[:alpha:]]",
    "[[:graph:]a]",
    "[![:punct:]]",
    "[[:upper:]-]",
    "{a,b}",
    "{1..3}",
    "{03..1..2}",
    "{a..c}",
    "!(a)",
    "!(*.a)",
    "@(a|b)",
    "+(a|b)",
    "*(a)",
    "?(b)",
    "+(!(a)|b)",
    "!(a|!(b))",
    "*(*(a))",
    "+(@(a|?(b)))",
    "!(@(a)|b)b",
    "**/",
    "/**",
    "/**/",
    "*.a",
    "./",
    '"',
    "😀",
    "***",
    ".",
    "{,a}",
    "${a}",
    "{{a,b}}",
    "{a},b}",
    "\u0001",
];
const S = [
    "",
    "a",
    "b",
    "c",
    "ab",
    "aa",
    "ba",
    "env",
    ".env",
    ".",
    "é",
    "a.b",
    "a.env",
    "1",
    "2",
    "03",
    "!a",
    "a-b",
    "[a]",
    "{",
    "x",
    "(",
    "😀",
    "a,b",
    "a$",
    "É",
    "A",
    "-",
    "\n",
];
const seq = (a, n) => Array.from({ length: 1 + R(n) }, () => pick(a)).join("");
const cases = [],
    want = [],
    N = +process.argv[3];
for (let i = 0; i < N; i++) {
    let glob = seq(G, 8);
    if (R(400) === 0) glob = glob.repeat(300);
    if (R(300) === 0) glob = "@(".repeat(R(20)) + glob;
    if (R(300) === 0) glob = "!(a)".repeat(R(7)) + "b";
    if (R(300) === 0) glob = "{".repeat(R(40)) + "a,b" + "}".repeat(40);
    if (R(300) === 0) glob = `{1..${R(3000)}}`;
    const paths = Array.from({ length: 12 }, () =>
        Array.from({ length: 1 + R(4) }, () => seq(S.slice(1), 3)).join("/"),
    );
    cases.push(JSON.stringify({ op: "walkglob", glob, paths }));
    try {
        const f = compileGlobPattern(glob, { dot: true });
        want.push(paths.map((p) => (f(p) ? 1 : 0)).join(""));
    } catch (e) {
        want.push(JSON.stringify({ error: e.message }));
    }
}
const out = execFileSync("/tmp/w/snap", { input: cases.join("\n") + "\n", maxBuffer: 1 << 30 })
    .toString()
    .split("\n");
let bad = 0,
    errors = 0,
    ones = 0;
cases.forEach((c, i) => {
    let g = out[i],
        w = want[i];
    if (w[0] === "{") {
        errors++;
        w = JSON.parse(w).error;
        try {
            g = JSON.parse(g).error;
        } catch {}
    } else ones += w.replaceAll("0", "").length;
    if (g !== w && bad++ < 8) console.log(c.slice(0, 400), "\n  got ", g.slice(0, 200), "\n  want", w.slice(0, 200));
});
console.log("differences", bad, "of", N, "errors", errors, "matches", ones);
