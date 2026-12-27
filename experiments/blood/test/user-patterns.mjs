import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
const req = createRequire("/tmp/w/15.4.0/x.js"),
    core = "/tmp/w/15.4.0/node_modules/@secretlint/core/module/";
const pm = req("picomatch"),
    { createRegExp } = req("@textlint/regexp-string-matcher");
import fs from "node:fs";
const base = fs.existsSync(core) ? core : req.resolve("@secretlint/core").replace(/[^/]*$/, "");
const { extractKeywords } = await import(base + "helper/extract-keywords.js"),
    { matchesInLine } = await import(base + "helper/matches-in-line.js"),
    { parseKeywordObject } = await import(base + "helper/keyword-guard.js");
process.on("uncaughtException", (e) => {
    console.log(String(e.stderr ?? e).slice(0, 400));
    process.exit(1);
});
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
    "{a,b}",
    "{1..3}",
    "!(a)",
    "!(*.a)",
    "@(a|b)",
    "+(a|b)",
    "*(a)",
    "?(b)",
    "+(a|aa)",
    "*(*(a))",
    "**/",
    "/**",
    "/**/",
    "*.a",
    "./",
    '"',
    "😀",
    "***",
    ".",
];
const S = [
    "",
    "a",
    "b",
    "c",
    "ab",
    "aa",
    "env",
    ".env",
    ".",
    "..",
    "é",
    "a.b",
    "a.env",
    "1",
    "2",
    "!a",
    "a-b",
    "[a]",
    "{",
    "x",
    "(",
    "a,b",
    "a$",
    "\n",
];
const T = [
    "a",
    "b",
    "key",
    "abc",
    "K",
    "é",
    "É",
    "ß",
    "\\d",
    "\\w",
    "\\s",
    "\\S",
    "\\W",
    "\\n",
    "\\r",
    "\\t",
    "\\.",
    "\\/",
    "/",
    "\\x41",
    "\\x0a",
    "\\u000a",
    "\\u0041",
    "\\u{41}",
    "\\p{L}",
    "\\cA",
    ".",
    "^",
    "$",
    "\\b",
    "(",
    ")",
    "(?:",
    "(?=",
    "(?!",
    "(?<=",
    "(?<!",
    "(?<n>",
    "(?i:",
    "|",
    "*",
    "+",
    "?",
    "{2}",
    "{0,3}",
    "{3,}",
    "*?",
    "[abc]",
    "[^a]",
    "[\\s]",
    "[a-z]",
    "\n",
    "-",
    "secret_",
    "token",
    " ",
    "\\k<n>",
    "\\-",
    "\\1",
    "😀",
    "\u2028",
];
const A = [
    "[",
    "]",
    "A-Z",
    "a-z",
    "0-9",
    "_",
    "-",
    "\\\\",
    "\\]",
    "\\d",
    "\\w",
    "\\-",
    "\\x",
    "^",
    "{40,}",
    "{1,}",
    "{0,}",
    "{1}",
    "{1,2}",
    "{01,}",
    "{256,}",
    "+",
    "*",
    "?",
    "é",
    "z-a",
    "a",
    "a--",
    ".",
];
const seq = (a, n) => Array.from({ length: 1 + R(n) }, () => pick(a)).join("");
const cases = [],
    want = [];
const N = +process.argv[3];
for (let i = 0; i < N; i++) {
    const op = i % 4 < 2 ? "glob" : i % 4 === 2 ? "pattern" : "guard";
    let w, c;
    if (op === "glob") {
        const glob = seq(G, 7),
            paths = Array.from({ length: 8 }, () =>
                Array.from({ length: 1 + R(4) }, () => pick(S)).join(pick(["/", "/", ""])),
            );
        c = { op, glob, paths };
        try {
            const m = pm(glob, { dot: true }, true);
            w =
                (m.state?.negated || m.state?.negatedExtglob ? "!" : ".") +
                paths.map((p) => (m(p) ? 1 : 0)).join("") +
                " " +
                pm.makeRe(glob, { dot: true }).source;
        } catch (e) {
            w = { error: e.message };
        }
    } else if (op === "pattern") {
        const b = seq(T, 8),
            text = R(4) ? `/${b}/${pick(["", "", "i", "g", "m", "s", "im", "y", "u", "ii", "ig"])}` : b;
        c = { op, text };
        try {
            const r = createRegExp(text);
            w = { flags: [...r.flags].sort().join(""), line: matchesInLine(r), keywords: extractKeywords(r) ?? [] };
        } catch (e) {
            w = { error: e.message };
        }
    } else {
        const item = {
            keyword: pick(["ab", "a", "é", "", 5, "00"]),
            after: R(8)
                ? R(2)
                    ? "[" + seq(A, 4) + "]" + pick(["{40,}", "{1,}", ...A])
                    : seq(A, 5)
                : pick([undefined, 5, null]),
        };
        if (!R(20)) item.x = 1;
        c = { op, item };
        try {
            const { guard: g } = parseKeywordObject(item);
            w = g.min + ":" + g.chars;
        } catch (e) {
            w = { error: e.message };
        }
    }
    cases.push(JSON.stringify(c));
    want.push(w);
}
const out = execFileSync("/tmp/w/snap", { input: cases.join("\n") + "\n", maxBuffer: 1 << 30 })
    .toString()
    .split("\n");
const bad = { glob: 0, pattern: 0, guard: 0 },
    errs = {};
let src = 0,
    shown = 0;
cases.forEach((c, i) => {
    const op = JSON.parse(c).op;
    let g = out[i],
        w = want[i],
        ok;
    if (typeof w === "string" && op === "glob") {
        const [gm, ...gs] = g.split(" "),
            [wm, ...ws] = w.split(" ");
        ok = gm === wm;
        if (gs.join(" ") !== ws.join(" ").replace(/\n/g, "\\n")) src++;
    } else if (typeof w === "string") ok = g === w;
    else {
        try {
            g = JSON.parse(g);
        } catch {}
        if (g.flags) g.flags = [...g.flags].sort().join("");
        ok = JSON.stringify(g) === JSON.stringify(w);
        if (!ok && op === "pattern" && w.error && g?.error) {
            errs.pattern = (errs.pattern ?? 0) + 1;
            return;
        }
    }
    if (!ok) {
        bad[op]++;
        if (shown++ < 12) console.log(c, "\n   got ", g, "\n   want", w);
    }
});
console.log(
    bad,
    "different error text of a regex:",
    errs.pattern ?? 0,
    "different source with the same matches:",
    src,
    "of",
    N,
);
