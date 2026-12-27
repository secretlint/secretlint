import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
const req = createRequire("/tmp/w/15.4.0/node_modules/rc-config-loader/lib/x.js");
const JSON5 = req("json5");
const Y = req("js-yaml");
const schema = Y.CORE_SCHEMA.withTags(Y.mergeTag, Y.timestampTag);
console.warn = () => {};
let s = +process.argv[2];
const N = +process.argv[3],
    R = (n) => ((s = (Math.imul(s, 1103515245) + 12345) >>> 0) >>> 8) % n,
    pick = (a) => a[R(a.length)];
const J = [
    "{",
    "}",
    "[",
    "]",
    ",",
    ":",
    '"id"',
    '"a\\n\\u00e9"',
    "'x'",
    "1",
    "-1.5e3",
    "+.5",
    "5.",
    "0x1F",
    "true",
    "false",
    "null",
    "NaN",
    "-Infinity",
    "a",
    "$b_1",
    "é",
    "\\u0061b",
    "//c\n",
    "/*x*/",
    "/*",
    "\n",
    " ",
    "\t",
    '"\\x41"',
    "'\\\n'",
    '"',
    "'",
    "\\",
    "01",
    "1e999",
    "-0",
    "1e21",
    "123456789012345678901",
    "0.0000001",
    '"\\ud83d\\ude00"',
    '"\\ud83d"',
    "\u00a0",
    "\ufeff",
    "@",
    "\u0001",
    '"rules"',
    '"a\nb"',
    "nul",
    "tru",
    "-",
    "e",
    ".",
];
const val = (d) => {
    const r = R(d > 3 ? 7 : 10);
    if (r < 7) return pick(['"id"', "1", "true", "null", "'q'", "-.5", '"é😀"', "0x1f", '"rules"', "1.50", "[]", "{}"]);
    const n = R(4),
        sp = () => pick(["", " ", "\n  ", "/*c*/", "//x\n"]);
    if (r < 9)
        return (
            "{" +
            sp() +
            Array.from(
                { length: n },
                () => pick(['"a"', "b", "'c'", "id", '"rules"', '"1"']) + sp() + ":" + sp() + val(d + 1),
            ).join(sp() + "," + sp()) +
            pick(["", "", ","]) +
            "}"
        );
    return "[" + Array.from({ length: n }, () => val(d + 1)).join("," + sp()) + pick(["", "", ","]) + "]";
};
const SC = [
    "a",
    "b c",
    "1",
    "0x1f",
    "0o17",
    "1.5",
    ".5",
    "-.inf",
    ".nan",
    "~",
    "null",
    "true",
    "False",
    "yes",
    "2020-01-01",
    "2020-02-30",
    "2001-12-14t21:59:43.10-05:00",
    "2001-12-14 21:59:43",
    "'it''s'",
    '"q\\n\\u00e9\\x41"',
    '"a\\\n   b"',
    "*x",
    "*y",
    "&x v",
    "&x",
    "&y",
    "!!str 1",
    "!!int 0b11",
    "!!int x",
    "!!float 1",
    "!!null ''",
    "!foo a",
    "!!map",
    "!!seq",
    "!<tag:yaml.org,2002:str> 5",
    "!e!int 3",
    "@a",
    "%b",
    "a: b",
    "a # c",
    "a#b",
    "-",
    "- x",
    "?",
    "? k",
    ":",
    "http://x:80/y",
    "[a, b]",
    "[a: 1, b]",
    "{a: 1, b, 'c': 2}",
    "{? a : 1}",
    "[? a : 1]",
    "[",
    "{a",
    "[a,, b]",
    "|",
    ">",
    "|-",
    "|+",
    ">-",
    ">2",
    "|1-",
    "|0",
    "'a",
    '"b',
    "é→😀",
    "a\tb",
    "a\u0007",
    "<<",
    "-0",
    "+12",
    "1e3",
    "1_000",
    "@",
    "`",
    '"\\q"',
    '"\\ud83d\\ude00"',
    "a\n   b\n\n   c",
    "'x\n\n  y '",
    "[a,\n b]",
    "{a: [1, {b: c}], d: *x}",
    "{<<: *x, a: 1}",
    "999999999999999999999",
    "0.1e-7",
];
const ind = (n) => " ".repeat(n);
const node = (d, n) => {
    const r = R(d > 3 ? 4 : 10);
    if (r < 4) return " " + pick(SC) + "\n";
    let o = pick(["", "", "", " &x", " &y", " !!map", " !!seq", " !!str", " &x !!map", " # note"]) + "\n";
    const c = 1 + R(3),
        st = pick([1, 2, 2, 2, 4]);
    if (r < 7) {
        for (let i = 0; i < c; i++)
            o +=
                pick([ind(n), ind(n), ind(n), ind(n), ind(n), ind(n), ind(n + 1), "\t"]) +
                pick(["a", "b", "c", "id", "rules", "<<", "'q'", "? k", "1", "&x a", "", "[a]", "a b", '"d"', "*x "]) +
                pick([":", ":", ":", ":", ":", ": ", " :", ""]) +
                node(d + 1, n + st);
    } else if (r < 9) {
        for (let i = 0; i < c; i++)
            o +=
                ind(n) +
                "-" +
                (R(3) === 0
                    ? " " +
                      pick(["a", "b", "id", "- "]) +
                      ":" +
                      " " +
                      pick(SC) +
                      "\n" +
                      ind(n + 2) +
                      "c:" +
                      node(d + 1, n + 4)
                    : node(d + 1, n + st));
    } else
        o =
            " " +
            pick(["|", ">", "|-", ">+", "|2", ">1"]) +
            pick(["", " # c"]) +
            "\n" +
            Array.from(
                { length: 1 + R(5) },
                () =>
                    pick([ind(n), ind(n + 1), ind(n + 2), "", ind(n) + "\t"]) +
                    pick(["text", "more words", "", " x", "# no", "a: b"]) +
                    "\n",
            ).join("");
    return o;
};
const cases = [],
    want = [];
const add = (op, text, f) => {
    if (!text.isWellFormed()) return;
    cases.push(JSON.stringify({ op, text }));
    try {
        want.push(JSON.stringify(f(text), (k, v) => v));
    } catch (e) {
        if (/circular/.test(e.message)) {
            cases.pop();
            return;
        }
        want.push(JSON.stringify({ error: e.message }));
    }
};
for (let i = 0; i < N; i++) {
    let t = R(3) ? val(0) : Array.from({ length: 1 + R(8) }, () => pick(J)).join(pick(["", " "]));
    if (R(4) === 0) {
        const k = R(t.length + 1);
        t = t.slice(0, k) + pick(J) + t.slice(k + R(2));
    }
    add("json5", t, (x) => [JSON5.parse(x)]);
    add("json", t.replaceAll("'", '"'), (x) => [JSON.parse(x)]);
    let y =
        pick([
            "",
            "",
            "",
            "",
            "---",
            "--- ",
            "%YAML 1.2\n---\n",
            "%TAG !e! tag:yaml.org,2002:\n---\n",
            "\ufeff",
            "# c\n",
            "%FOO b\n---",
            "--- |\n",
            "...\n",
        ]) + node(0, 0).replace(/^\n/, "");
    if (R(6) === 0) y += pick(["---\na: 1\n", "...\n", "...\n---\nb\n", "--- x", "\ufeff---\nz"]);
    if (R(5) === 0) {
        const k = R(y.length + 1);
        y =
            y.slice(0, k) +
            pick([" ", "\n", "\t", ":", "-", "'", '"', "\r\n", "&x ", "!!str ", ",", "}", "#"]) +
            y.slice(k + R(2));
    }
    if (R(12) === 0) y = y.replaceAll("\n", "\r\n");
    add("yaml", y, (x) => Y.loadAll(x, { schema }));
}
let out;
try {
    out = execFileSync(process.env.SNAP ?? "/tmp/w/snap", {
        input: cases.join("\n") + "\n",
        maxBuffer: 1 << 30,
        stdio: ["pipe", "pipe", "pipe"],
    })
        .toString()
        .split("\n");
} catch (e) {
    console.log(
        String(e.stderr).slice(0, 900),
        (e.stdout?.toString() ?? "").split("\n").length,
        cases[(e.stdout?.toString() ?? "\n").split("\n").length - 1],
    );
    process.exit(1);
}
const n = {},
    bad = {},
    msg = {};
cases.forEach((c, i) => {
    const op = JSON.parse(c).op;
    const w = want[i],
        g = out[i] ?? "";
    n[op] ??= [0, 0];
    n[op][w[0] === "{" ? 1 : 0]++;
    if (g === w) return;
    let same = false;
    try {
        const canon = (v) =>
            Array.isArray(v)
                ? v.map(canon)
                : v && typeof v === "object"
                  ? Object.fromEntries(
                        Object.keys(v)
                            .sort()
                            .map((k) => [k, canon(v[k])]),
                    )
                  : typeof v === "string" && /^\d{4}-\d\d?-\d\d?/.test(v)
                    ? "DATE"
                    : typeof v === "string"
                      ? v.toWellFormed()
                      : v;
        const a = JSON.parse(g),
            b = JSON.parse(w);
        if (!Array.isArray(b) && !Array.isArray(a)) {
            msg[op] = (msg[op] ?? 0) + 1;
            if (msg[op] < 4) console.log("MSG", c, "\n  got ", g.slice(0, 300), "\n  want", w.slice(0, 300));
            return;
        }
        same =
            JSON.stringify(canon(a)).replaceAll("{}", '"DATE"') === JSON.stringify(canon(b)).replaceAll("{}", '"DATE"');
    } catch {}
    if (same) return;
    bad[op] = (bad[op] ?? 0) + 1;
    if (bad[op] < 5) console.log("BAD", c, "\n  got ", g.slice(0, 300), "\n  want", w.slice(0, 300));
});
console.log(
    "ok/error cases",
    JSON.stringify(n),
    "result differs",
    JSON.stringify(bad),
    "message differs",
    JSON.stringify(msg),
);
