// The snapshot tests of @secretlint/formatter, and random results compared with the formatter of 15.4.0
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { stripTypeScriptTypes } from "node:module";
const T = "/home/user/secretlint/packages/@secretlint/formatter/test/";
const N = +(process.argv[3] ?? 0);
let s = +(process.argv[2] ?? 1);
process.env.FORCE_COLOR = "1";
process.env.FORCE_HYPERLINK = "1";
delete process.env.NO_COLOR;
const load = async (f, dir) => {
    const code = stripTypeScriptTypes(fs.readFileSync(f, "utf8"))
        .replace(/import .*?;\n/g, "")
        .replaceAll("import.meta.url", "0")
        .replace(/const __dirname = .*;\n/, "");
    // oxlint-disable-next-line typescript/no-implied-eval -- the module of a snapshot is read without its imports
    return new Function("path", "__dirname", code.replace("export const results", "const results") + ";return results")(
        path,
        dir,
    );
};
const input = await load(T + "snapshots/input.ts", T + "snapshots"),
    raw = await load(T + "formatters/lint-fixtures.ts", T + "formatters");
const { loadFormatter } = await import("/tmp/w/15.4.0/node_modules/@secretlint/formatter/module/index.js");
const { applyMask } = await import("/tmp/w/15.4.0/node_modules/@secretlint/core/module/index.js");
const cases = [],
    want = [],
    names = [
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
const add = (c, w, norm = (x) => x) => {
    cases.push(JSON.stringify(c));
    want.push([w, norm]);
};
const snap = (v) =>
    v
        .replaceAll(T + "snapshots", "[SNAPSHOT]")
        .replace(/\\([ntr])/g, "_!!!_$1")
        .replace(/\\/g, "/")
        .replace(/_!!!_/g, "\\")
        .replace(/\r?\n/g, "\n");
for (const name of names)
    add(
        { op: "format", name, results: input },
        snap(fs.readFileSync(T + `snapshots/output.${name}.txt`, "utf8")),
        snap,
    );
const linked = input.map((r) => ({
    ...r,
    messages: r.messages.map((m, i) => (i ? m : { ...m, docsUrl: `https://example.com/docs#${m.messageId}` })),
}));
for (const name of ["stylish", "pretty-error", "table"])
    add(
        { op: "format", name, results: linked, color: true, links: true, styles: true },
        snap(fs.readFileSync(T + `snapshots/output.${name}.color.txt`, "utf8")),
        (v) => snap(v).replaceAll("\u001B", "<ESC>").replaceAll("\u0007", "<BEL>"),
    );
for (const f of fs.readdirSync(T + "formatters/snapshots")) {
    const name = f.match(/^output\.(.*)\.txt$/)[1];
    add({ op: "format", raw: true, name, results: raw }, fs.readFileSync(T + "formatters/snapshots/" + f, "utf8"));
}
const snapCount = cases.length;
let bad = {},
    total = 0;
const R = (n) => ((s = (Math.imul(s, 1103515245) + 12345) >>> 0) >>> 8) % n,
    pick = (a) => a[R(a.length)];
const W = [
    "found secret: ",
    "**** ",
    "a",
    "word",
    "https://example.com/a/b_c.d,e;f-g",
    "日本語",
    "、",
    "👍🏽",
    "👨‍👩‍👧",
    "🇯🇵",
    "é",
    "é",
    "\n",
    "\t",
    "  ",
    " ",
    "'",
    '"',
    "<a&b>",
    "%",
    ":",
    ",",
    "\r\n",
    "\u001b[31mred\u001b[0m",
    "\u001b]8;;x\u0007",
    "\u0000",
    "\u0085",
    "\u2028",
    "\ufeff",
    "x".repeat(30),
    "y".repeat(70),
    "12 34",
    "#️⃣",
    "🏴󠁧󠁢󠁥󠁮󠁧󠁿",
    "\u200d",
    ".",
    "#",
    "- ",
    "\\",
    "—",
    "①",
    "ﾊ",
    "❤️",
    "❤",
    "\u00a0",
    "\uffff",
];
const text = (n) => Array.from({ length: 1 + R(n) }, () => pick(W)).join(pick(["", "", " "]));
fs.mkdirSync("/tmp/fmt" + s, { recursive: true });
const dir = "/tmp/fmt" + s;
for (let i = 0; i < N; i++) {
    const results = Array.from({ length: R(4) }, (_, k) => {
        const p = pick([`${dir}/${i % 50}-${k}.txt`, `/no/such/${text(3).replace(/\0/g, "")}`]);
        let src = Array.from({ length: 1 + R(6) }, () => text(6)).join("\n");
        if (p.startsWith(dir)) fs.writeFileSync(p, src);
        const lines = src.split("\n");
        const n = R(4);
        return {
            filePath: p,
            sourceContentType: "text",
            messages: Array.from({ length: n }, () => {
                const fix = (t, k) =>
                    t.charCodeAt(k) >= 0xdc00 &&
                    t.charCodeAt(k) < 0xe000 &&
                    t.charCodeAt(k - 1) >= 0xd800 &&
                    t.charCodeAt(k - 1) < 0xdc00
                        ? k - 1
                        : k;
                const line = 1 + R(lines.length),
                    column = fix(lines[line - 1], R(lines[line - 1].length + 1));
                const a = fix(src, R(src.length + 2)),
                    b = Math.max(a, fix(src, a + R(12)));
                return {
                    message: text(10),
                    range: [a, b],
                    type: "message",
                    ruleId: pick(["@secretlint/secretlint-rule-aws", "secretlint", "@secretlint/aws"]),
                    ...(R(2) ? { ruleParentId: "@secretlint/secretlint-rule-preset-recommend" } : {}),
                    loc: { start: { line, column }, end: { line: line + R(3), column: R(9) } },
                    severity: pick(["error", "error", "warning", "info"]),
                    messageId: pick(["AWSSecretAccessKey", "UNREADABLE_FILE"]),
                    ...(R(3) ? { docsUrl: "https://example.com/a#b" } : {}),
                };
            }),
        };
    });
    const name = names[i % 12],
        color = R(2) === 0,
        styles = R(2) === 0,
        links = R(2) === 0;
    const src = new Map(
        results.map((r) => [r.filePath, fs.existsSync(r.filePath) ? fs.readFileSync(r.filePath, "utf8") : undefined]),
    );
    process.env.FORCE_COLOR = styles ? "1" : "0";
    let w;
    // `terminalLink` keeps its first answer, so the links are always supported here
    try {
        w = (
            await loadFormatter({ formatterName: name, color, terminalLink: links, getSource: (p) => src.get(p) })
        ).format(results);
    } catch (e) {
        w = { error: e.message };
    }
    // the files are written again by later cases, so give the driver its own copy
    const own = results.map((r) => {
        if (src.get(r.filePath) === undefined) return r;
        return r;
    });
    cases.push(JSON.stringify({ op: "format", name, results: own, color, styles, links }));
    want.push([w, (x) => x]);
    if (N && i % 50 === 49) flush();
}

function flush() {
    let out;
    try {
        out = execFileSync("/tmp/w/snap", {
            input: cases.join("\n") + "\n",
            maxBuffer: 1 << 30,
            stdio: ["pipe", "pipe", "pipe"],
        })
            .toString()
            .split("\n");
    } catch (e) {
        console.log(String(e.stderr).slice(0, 700));
        process.exit(1);
    }
    cases.forEach((c, i) => {
        total++;
        let g = JSON.parse(out[i]);
        const [w, norm] = want[i];
        if (typeof g === "string") g = norm(g);
        const wf = (x) =>
            JSON.stringify(x).replaceAll(
                /\\ud[89ab][0-9a-f]{2}(?!\\ud[c-f])|(?<!\\ud[89ab][0-9a-f]{2})\\ud[c-f][0-9a-f]{2}/g,
                "\ufffd",
            );
        if (wf(g) === wf(w)) return;
        const n = JSON.parse(c).name + (total <= snapCount ? " SNAPSHOT" : "");
        bad[n] = (bad[n] ?? 0) + 1;
        if (bad[n] > 1) return;
        const a = wf(g),
            b = wf(w);
        let k = 0;
        while (a[k] === b[k]) k++;
        console.log(
            "DIFF",
            n,
            c.slice(0, 200),
            "\n got ",
            a.slice(Math.max(0, k - 60), k + 80),
            "\n want",
            b.slice(Math.max(0, k - 60), k + 80),
        );
    });
    cases.length = 0;
    want.length = 0;
}
flush();
// masks of bytes and strings
for (let i = 0; i < N; i++) {
    let b = Buffer.from((R(3) ? "" : "\ufeff") + text(8));
    if (R(2)) {
        b = Buffer.from(b);
        for (let k = R(4); k > 0 && b.length; k--) b[R(b.length)] = R(256);
    }
    const ranges = Array.from({ length: R(4) }, () => {
        const a = R(40);
        return [a, a + R(12)];
    });
    cases.push(JSON.stringify({ op: "mask", name: "mask", bytes: [...b], ranges }));
    want.push([
        [
            // oxlint-disable-next-line typescript/no-misused-spread -- code points are wanted
            ...applyMask(
                b,
                ranges.map((range) => ({ range })),
            ),
        ]
            .map((x) => x + " ")
            .join(""),
        (x) => x,
    ]);
}
if (cases.length) {
    const out = execFileSync("/tmp/w/snap", { input: cases.join("\n") + "\n", maxBuffer: 1 << 30 })
        .toString()
        .split("\n");
    let d = 0;
    cases.forEach((c, i) => {
        if (out[i] !== want[i][0] && d++ < 2) console.log("MASK", c, out[i], want[i][0]);
    });
    console.log("masks", cases.length, "different", d);
}
console.log("cases", total, "snapshots", snapCount, "different", JSON.stringify(bad));
