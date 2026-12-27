// Writes rules.blood: the built-in rules and presets of @secretlint/core as data. The keywords, the guards, the regular
// expressions, the scopes and the messages are copied as they are.
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
const from = process.env.SECRETLINT ?? "/tmp/ref";
const load = (name, base) => import(createRequire(path.join(from, base, "x.js")).resolve(name));
const b = await load("@secretlint/core/builtin", "packages/@secretlint/node");
const str = (s) => {
    let o = '"';
    for (const c of s) {
        const n = c.codePointAt(0);
        o +=
            c === "$"
                ? "$$"
                : c === "\n"
                  ? "\\n"
                  : c === "\t"
                    ? "\\t"
                    : c === "\r"
                      ? "\\r"
                      : c === '"' || c === "\\"
                        ? "\\" + c
                        : n < 32
                          ? `\\u{${n.toString(16)}}`
                          : c;
    }
    return o + '"';
};
const rules = [],
    pats = [],
    kws = [],
    msgs = [],
    maps = [];
const M = "\u0001";
const msgOf = (ri, id) => msgs.findIndex((m) => m.ri === ri && m.id === id);
// The check that a pattern does after its regular expression, which the engine has as code
const CHECK = {
    "aws#0": 1,
    "aws#2": 2,
    "privatekey#0": 3,
    "npm#0": 4,
    "npm#1": 5,
    "basicauth#0": 6,
    "sendgrid#0": 7,
    "github#0": 8,
    "github#1": 8,
    "github#2": 8,
    "1password#0": 9,
    "database-connection-string#0": 10,
    "database-connection-string#1": 10,
    "database-connection-string#2": 10,
    "docker#2": 11,
    "nuntiq#0": 12,
    "sentry#0": 13,
    "supabase#1": 14,
};
const FIXED = {
    "aws#0": "AWSAccessKeyID",
    "aws#2": "AWSSecretAccessKey",
    "privatekey#0": "PrivateKey",
    "npm#0": "PackageJSON_xOauthToken",
    "npm#1": "Npmrc_authToken",
    "basicauth#0": "BasicAuth",
    "sendgrid#0": "SENDGRID_KEY",
    "github#0": "GITHUB_TOKEN",
    "github#1": "GITHUB_TOKEN",
    "github#2": "GITHUB_TOKEN",
    "1password#0": "OPS_TOKEN",
    "database-connection-string#0": "MongoDBConnection",
    "database-connection-string#1": "MySQLConnection",
    "database-connection-string#2": "PostgreSQLConnection",
    "sentry#0": "SENTRY_ORGANIZATION_TOKEN",
};
// The named group that chooses the message, and its values
const GROUP = {
    "stripe#0": "prefix",
    "cloudflare#0": "prefix",
    "vercel#0": "prefix",
    "tailscale#0": "type",
    "nuntiq#0": "kind",
};
const NUNTIQ = { ck: "NUNTIQ_CUSTOMER_API_KEY", pk: "NUNTIQ_PARTNER_API_KEY", rs: "NUNTIQ_ROTATION_SECRET" };
const probe = (r, p, groups) => {
    let out;
    p.report(
        { text: "T", range: [0, 1], captures: ["T"], groups },
        {
            options: {},
            source: {},
            createTranslator: () => (id, props) => ({ id, props }),
            report: (d) => {
                out = d;
            },
        },
    );
    return out?.message;
};
// The tests of secretlint use this rule from its own package. Packages can not be loaded here, so it is built in.
const example = (await load("@secretlint/secretlint-rule-example", "packages/secretlint")).creator;
const exampleRule = {
    ...example,
    patterns: [
        {
            pattern: /SECRET/g,
            keywords: example.meta.keywords,
            report: (m, c) => c.report({ message: c.createTranslator()("EXAMPLE_MESSAGE", { ID: m.text }) }),
        },
    ],
    meta: { ...example.meta, keywords: undefined },
};
for (const r of [...b.builtinRules, exampleRule]) {
    const id = r.meta.id,
        short = id.replace("@secretlint/secretlint-rule-", ""),
        ri = rules.length;
    const types = r.meta.supportedContentTypes;
    const kind =
        short === "gcp" ? 1 : short === "filter-comments" ? 2 : short === "azure" ? 3 : short === "pattern" ? 4 : 0;
    if (kind === 0 && !r.patterns) throw Error("a rule without patterns: " + id);
    const m0 = msgs.length;
    for (const [mid, m] of Object.entries(r.messages)) {
        for (const l of Object.keys(m)) if (l !== "en" && l !== "ja") throw Error("locale " + l);
        const text = (f) => (f ? f(new Proxy({}, { get: (_t, k) => M + String(k) + M })) : "");
        msgs.push({ ri, id: mid, en: text(m.en), ja: text(m.ja) });
    }
    const k0 = kws.length;
    for (const k of r.meta.keywords ?? []) kws.push([k, ""]);
    const rule = {
        id,
        url: r.meta.docs?.url ?? "",
        text: types.includes("text") || types.includes("all"),
        binary: types.includes("binary") || types.includes("all"),
        kind,
        k0,
        k1: kws.length,
        m0,
        m1: msgs.length,
        p0: pats.length,
        dummy: r.patterns !== undefined && kind !== 4,
    };
    rules.push(rule);
    (r.patterns ?? []).forEach((p, i) => {
        const nm = `${short}#${i}`;
        for (const k of Object.keys(p))
            if (!["pattern", "keywords", "scope", "when", "report"].includes(k)) throw Error("field " + k);
        const pk0 = kws.length;
        for (const k of p.keywords) kws.push(typeof k === "string" ? [k, ""] : [k.keyword, k.after]);
        const x0 = maps.length;
        let msg;
        const g = GROUP[nm];
        if (g) {
            const values =
                nm === "tailscale#0"
                    ? ["api", "auth", "client", "scim", "webhook"]
                    : new RegExp(`\\(\\?<${g}>([^()]*)\\)`).exec(p.pattern.source)[1].split("|");
            for (const v of values) {
                const id2 = nm === "nuntiq#0" ? NUNTIQ[v] : probe(r, p, { [g]: v }).id;
                maps.push([v, msgOf(ri, id2)]);
                if (msgOf(ri, id2) < 0) throw Error("no message " + id2);
            }
            msg = nm === "tailscale#0" ? msgOf(ri, probe(r, p, { type: "?" }).id) : maps[x0][1];
        } else if (FIXED[nm]) msg = msgOf(ri, FIXED[nm]);
        else {
            const q = probe(r, p, {});
            if (!q) throw Error("no report " + nm);
            msg = msgOf(ri, q.id);
            if (Object.values(q.props).join() !== "T") throw Error("props " + nm);
        }
        if (msg < 0) throw Error("no message for " + nm);
        pats.push({
            src: p.pattern.source,
            flags: p.pattern.flags,
            line: p.scope === "line",
            when: p.when ?? "",
            k0: pk0,
            k1: kws.length,
            check: CHECK[nm] ?? 0,
            msg,
            group: g ?? "",
            x0,
            x1: maps.length,
        });
    });
    rule.p1 = pats.length;
}
for (const m of msgs) {
    const keys = [...new Set([...m.en.matchAll(/\u0001([^\u0001]*)\u0001/g)].map((x) => x[1]))];
    m.keys = m.id === "GITHUB_TOKEN" && keys.length === 2 ? ["KEY", "typeName"] : keys;
}
const presets = [b.presetRecommend, b.presetCanary];
const list = (n, t, xs, f = (x) => x) =>
    `pub const ${n}: [${t}; ${xs.length}] = [\n${Array.from(
        { length: Math.ceil(xs.length / 8) },
        (_, i) =>
            "    " +
            xs
                .slice(i * 8, i * 8 + 8)
                .map(f)
                .join(", "),
    ).join(",\n")}\n]\n`;
const bit = (x) => (x ? 1 : 0);
let o =
    "/// Generated by gen/rules.mjs from the built-in rules of @secretlint/core. Do not edit.\nnamespace slcore\n\n";
o += list("RULE_IDS", "str", rules, (r) => str(r.id)) + list("RULE_URLS", "str", rules, (r) => str(r.url));
o +=
    "/// text, binary, kind, keywords from, to, messages from, to, patterns from, to, ignores dummy values\npub const RULE_FIELDS: u64 = 10\n";
o += list("RULES", "u32", rules, (r) =>
    [bit(r.text), bit(r.binary), r.kind, r.k0, r.k1, r.m0, r.m1, r.p0, r.p1, bit(r.dummy)].join(", "),
);
o += list("KEYWORDS", "str", kws, (k) => str(k[0])) + list("KEYWORD_GUARDS", "str", kws, (k) => str(k[1]));
o +=
    list("PATTERN_SOURCES", "str", pats, (p) => str(p.src)) +
    list("PATTERN_FLAGS", "str", pats, (p) => str(p.flags)) +
    list("PATTERN_WHENS", "str", pats, (p) => str(p.when)) +
    list("PATTERN_GROUPS", "str", pats, (p) => str(p.group));
o += "/// line scope, keywords from, to, check, message, choices from, to\npub const PATTERN_FIELDS: u64 = 7\n";
o += list("PATTERNS", "u32", pats, (p) => [bit(p.line), p.k0, p.k1, p.check, p.msg, p.x0, p.x1].join(", "));
o += list("CHOICE_NAMES", "str", maps, (m) => str(m[0])) + list("CHOICE_MSGS", "u32", maps, (m) => m[1]);
o +=
    list("MSG_IDS", "str", msgs, (m) => str(m.id)) +
    list("MSG_EN", "str", msgs, (m) => str(m.en)) +
    list("MSG_JA", "str", msgs, (m) => str(m.ja)) +
    list("MSG_KEYS", "str", msgs, (m) => str(m.keys.join(",")));
for (const [n, p] of [
    ["RECOMMEND", presets[0]],
    ["CANARY", presets[1]],
])
    o +=
        `pub const PRESET_${n}_ID: str = ${str(p.meta.id)}\n` +
        list("PRESET_" + n, "u32", p.rules, (r) => rules.findIndex((x) => x.id === r.meta.id));
fs.writeFileSync(
    process.argv[2],
    o.replace(/: \[(\w+); (\d+)\] = \[\n([\s\S]*?)\n\]\n/g, (all, t, n, body) =>
        t === "u32" ? `: [${t}; ${body.split(",").length}] = [\n${body}\n]\n` : all,
    ),
);
console.log(
    rules.length,
    "rules",
    pats.length,
    "patterns",
    kws.length,
    "keywords",
    msgs.length,
    "messages",
    presets.map((p) => p.rules.length),
);
console.log(msgs.filter((m) => m.keys.length !== 1).map((m) => m.ri + " " + m.id + " " + m.keys));
