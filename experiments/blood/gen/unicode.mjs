// Writes unicode.blood: the character properties and the case folding that the regular expression engine needs.
// Everything is read from the JavaScript engine that runs this script.
import fs from "node:fs";
const names = fs
    .readFileSync(new URL("./scripts.txt", import.meta.url), "utf8")
    .split("\n")
    .filter(Boolean);
const ok = (p) => {
    try {
        return new RegExp(`\\p{${p}}`, "u");
    } catch {
        return undefined;
    }
};
const LEAF = "Lu Ll Lt Lm Lo Mn Mc Me Nd Nl No Pc Pd Ps Pe Pi Pf Po Sm Sc Sk So Zs Zl Zp Cc Cf Cs Co Cn".split(" ");
const GROUPS =
    "L LC M N P S Z C Letter Cased_Letter Uppercase_Letter Lowercase_Letter Titlecase_Letter Modifier_Letter Other_Letter Mark Combining_Mark Nonspacing_Mark Spacing_Mark Enclosing_Mark Number Decimal_Number digit Letter_Number Other_Number Punctuation punct Connector_Punctuation Dash_Punctuation Open_Punctuation Close_Punctuation Initial_Punctuation Final_Punctuation Other_Punctuation Symbol Math_Symbol Currency_Symbol Modifier_Symbol Other_Symbol Separator Space_Separator Line_Separator Paragraph_Separator Other Control cntrl Format Surrogate Private_Use Unassigned".split(
        " ",
    );
const BINARY =
    "ASCII Any Assigned ASCII_Hex_Digit AHex Alphabetic Alpha Bidi_Control Bidi_C Bidi_Mirrored Bidi_M Case_Ignorable CI Cased Changes_When_Casefolded CWCF Changes_When_Casemapped CWCM Changes_When_Lowercased CWL Changes_When_NFKC_Casefolded CWKCF Changes_When_Titlecased CWT Changes_When_Uppercased CWU Dash Default_Ignorable_Code_Point DI Deprecated Dep Diacritic Dia Emoji Emoji_Component EComp Emoji_Modifier EMod Emoji_Modifier_Base EBase Emoji_Presentation EPres Extended_Pictographic ExtPict Extender Ext Grapheme_Base Gr_Base Grapheme_Extend Gr_Ext Hex_Digit Hex IDS_Binary_Operator IDSB IDS_Trinary_Operator IDST ID_Continue IDC ID_Start IDS Ideographic Ideo Join_Control Join_C Logical_Order_Exception LOE Lowercase Lower Math Noncharacter_Code_Point NChar Pattern_Syntax Pat_Syn Pattern_White_Space Pat_WS Quotation_Mark QMark Radical Regional_Indicator RI Sentence_Terminal STerm Soft_Dotted SD Terminal_Punctuation Term Unified_Ideograph UIdeo Uppercase Upper Variation_Selector VS White_Space space XID_Continue XIDC XID_Start XIDS".split(
        " ",
    );
const bytes = [],
    blobs = new Map(),
    table = [];
const varint = (n) => {
    const o = [];
    while (n > 127) {
        o.push((n & 127) | 128);
        n >>>= 7;
    }
    o.push(n);
    return o;
};
const add = (name, re) => {
    if (!re) return;
    const out = [];
    let last = 0,
        start = -1;
    for (let c = 0; c <= 0x110000; c++) {
        const m = c < 0x110000 && re.test(String.fromCodePoint(c));
        if (m && start < 0) start = c;
        if (!m && start >= 0) {
            out.push(...varint(start - last), ...varint(c - 1 - start));
            last = c - 1;
            start = -1;
        }
    }
    const key = out.join();
    if (!blobs.has(key)) {
        blobs.set(key, [bytes.length, out.length]);
        bytes.push(...out);
    }
    table.push([name, ...blobs.get(key)]);
};
for (const p of [...LEAF, ...GROUPS]) {
    const r = ok(p);
    if (r) {
        add(p, r);
        table.at(-1)[0] = "gc=" + p;
    }
}
for (const p of BINARY) add(p, ok(p));
for (const p of names) {
    add("sc=" + p, ok("Script=" + p));
    add("scx=" + p, ok("scx=" + p));
}
// Case folding. `simple` is Canonicalize() without the "u" flag, `fold` is with it. A row is [first, last, step, difference].
const canon = (c) => {
    if (c >= 0xd800 && c < 0xe000) return c;
    const u = String.fromCodePoint(c).toUpperCase();
    const x = u.codePointAt(0);
    return c > 0xffff || u.length !== 1 || (c >= 128 && x < 128) ? c : x;
};
const simple = [],
    fold = [];
const groups = new Map();
for (let c = 0; c < 0x1ffff; c++) {
    if (c >= 0xd800 && c < 0xe000) continue;
    if (canon(c) !== c) simple.push([c, canon(c)]);
    // characters that match each other with "iu" are found with the case mappings
    const s = String.fromCodePoint(c),
        set = new Set([s]);
    for (const t of [s.toLowerCase(), s.toUpperCase(), s.toUpperCase().toLowerCase(), s.toLowerCase().toUpperCase()])
        if (Array.from(t).length === 1) set.add(t);
    const re = new RegExp(`^${/[A-Za-z]/.test(s) || c > 127 ? s : "\\" + "u{" + c.toString(16) + "}"}$`, "iu");
    const same = [...set].filter((x) => re.test(x)).map((x) => x.codePointAt(0));
    if (same.length > 1) groups.set(c, same);
}
const root = new Map();
const find = (x) => {
    while (root.has(x) && root.get(x) !== x) x = root.get(x);
    return x;
};
for (const [c, same] of groups)
    for (const x of same) {
        const a = find(c),
            b = find(x);
        if (a !== b) root.set(Math.max(a, b), Math.min(a, b));
    }
for (const c of [...groups.keys()].sort((a, b) => a - b)) if (find(c) !== c) fold.push([c, find(c)]);
const rows = (pairs) => {
    const out = [];
    for (const [c, t] of pairs) {
        const d = t - c,
            r = out.at(-1);
        if (r && r[3] === d && (c - r[1] === r[2] || (r[0] === r[1] && c - r[1] <= 2))) {
            r[2] = c - r[1];
            r[1] = c;
        } else out.push([c, c, 1, d]);
    }
    return out;
};
const arr = (n, t, xs) =>
    `pub const ${n}: [${t}; ${xs.length}] = [\n${Array.from({ length: Math.ceil(xs.length / 24) }, (_, i) => "    " + xs.slice(i * 24, i * 24 + 24).join(", ")).join(",\n")}\n]\n`;
let o =
    "/// Generated by gen/unicode.mjs from the Unicode data of the JavaScript engine. Do not edit.\nnamespace slcore\n\n";
o += "/// Ranges of characters, as differences in a variable length code.\n" + arr("UNICODE_RANGES", "u8", bytes);
o += `/// The name of a property, and its place in \`UNICODE_RANGES\`.\npub const UNICODE_NAMES: [str; ${table.length}] = [\n    ${table.map((t) => JSON.stringify(t[0])).join(", ")}\n]\n`;
o += arr(
    "UNICODE_PLACES",
    "u32",
    table.flatMap((t) => [t[1], t[2]]),
);
const flat = (r) => rows(r).flatMap(([a, b, s, d]) => [a, b, s, d < 0 ? d + 2 ** 32 : d]);
o +=
    "/// Rows of [first, last, step, difference]: the character that stands for its cases.\n" +
    arr("CASE_SIMPLE", "u32", flat(simple)) +
    arr("CASE_FOLD", "u32", flat(fold));
fs.writeFileSync(process.argv[2], o);
console.log(
    bytes.length,
    "bytes of ranges",
    table.length,
    "names",
    rows(simple).length,
    rows(fold).length,
    "case rows",
);
