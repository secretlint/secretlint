// Writes a file for each built-in rule and preset of @secretlint/core. The keywords, the guards, the regular expressions,
// the scopes and the messages are copied as they are. What a rule does in JavaScript is written by hand below the line
// "// ---- logic ----" of its file, which this script keeps.
// usage: rules.mjs CORE_DIRECTORY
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
// The function that checks a match of a pattern, below the line "logic" in the file of the rule
const CHECK = {
    "aws#0": "check_aws_access_key",
    "aws#2": "check_aws_secret_key",
    "privatekey#0": "check_private_key",
    "npm#0": "check_npm_package",
    "npm#1": "check_npmrc",
    "basicauth#0": "check_basicauth",
    "sendgrid#0": "check_sendgrid",
    "github#0": "check_github",
    "github#1": "check_github",
    "github#2": "check_github",
    "1password#0": "check_one_password",
    "database-connection-string#0": "check_database",
    "database-connection-string#1": "check_database",
    "database-connection-string#2": "check_database",
    "docker#2": "check_docker_swarm",
    "nuntiq#0": "check_nuntiq",
    "sentry#0": "check_sentry",
    "supabase#1": "check_supabase_secret",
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
        short,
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
            check: CHECK[nm] ?? "",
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
const KINDS = ["Patterns", "Gcp", "FilterComments", "Azure", "UserPatterns"];
const LOGIC = "// ---- logic ----";
const HEAD = "/// Written by gen/rules.mjs from @secretlint/core";
const core = process.argv[2];
const upper = (r) => r.short.replaceAll("-", "_").toUpperCase();
const lower = (r) => r.short.replaceAll("-", "_");
const words = (xs, f) => (xs.length === 0 ? "[]" : `[${xs.map(f).join(", ")}]`);
const pair = (k) => `(${str(k[0])}, ${str(k[1])})`;
const checkName = (f) => f.replace(/^check|_(.)/g, (_all, c) => (c ?? "").toUpperCase());
const write = (file, text) => {
    const old = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "";
    const logic = old.includes(LOGIC) ? "\n" + old.slice(old.indexOf(LOGIC)) : "";
    fs.writeFileSync(file, text + logic);
};
fs.mkdirSync(path.join(core, "rules"), { recursive: true });
fs.mkdirSync(path.join(core, "presets"), { recursive: true });
for (const r of rules) {
    const file = path.join(core, "rules", `${r.short}.blood`);
    const hasLogic = fs.existsSync(file) && fs.readFileSync(file, "utf8").includes(LOGIC);
    const kept = hasLogic ? ', except the part below "logic"' : "";
    let o = `${HEAD}${kept}.\nnamespace slcore\n\npub const ID_${upper(r)}: str = ${str(r.id)}\n\n`;
    o += `pub fn rule_${lower(r)}() -> Rule {\n    let rule: Rule = Rule.new(ID_${upper(r)}, ${str(r.url)})\n`;
    if (r.kind) o += `    rule.kind = RuleKind.${KINDS[r.kind]}\n`;
    if (!r.text) o += "    rule.text = false\n";
    if (r.binary) o += "    rule.binary = true\n";
    if (!r.dummy) o += "    rule.ignores_dummy = false\n";
    if (r.k1 > r.k0) o += `    rule.keywords = ${words(kws.slice(r.k0, r.k1), (k) => str(k[0]))}\n`;
    for (const m of msgs.slice(r.m0, r.m1))
        o += `    rule.add_message(${str(m.id)}, ${str(m.en)}, ${str(m.ja)}, ${words(m.keys, str)})\n`;
    for (const p of pats.slice(r.p0, r.p1)) {
        const add = p.line ? "add_line_pattern" : "add_file_pattern";
        const keywords = words(kws.slice(p.k0, p.k1), pair);
        o += `    rule.${add}(\n        ${str(p.src)}, ${str(p.flags)},\n        ${keywords}, ${str(msgs[p.msg].id)},\n    )\n`;
        if (p.when) o += `    rule.set_when(${str(p.when)})\n`;
        if (p.group)
            o += `    rule.set_choices(${str(p.group)}, ${words(maps.slice(p.x0, p.x1), (m) => pair([m[0], msgs[m[1]].id]))})\n`;
        if (p.check) o += `    rule.set_check(RuleCheck.${checkName(p.check)})\n`;
    }
    write(file, o + "    rule\n}\n");
}
const lines = (xs) => xs.map((x) => `    ${x},\n`).join("");
let index = `${HEAD}.\nnamespace slcore\n\n`;
rules.forEach((r, i) => (index += `pub const RULE_${upper(r)}: u32 = ${i}\n`));
index += `\npub const RULE_IDS: [str; ${rules.length}] = [\n${lines(rules.map((r) => "ID_" + upper(r)))}]\n\n`;
index += "/// The rule at the index.\npub fn builtin_rule(index: u32) -> Rule {\n    match index {\n";
rules.slice(0, -1).forEach((r, i) => (index += `        ${i} => rule_${lower(r)}(),\n`));
index += `        _ => rule_${lower(rules.at(-1))}(),\n    }\n}\n`;
const checks = [...new Set(Object.values(CHECK))];
index += "\n/// The checks in the files of the rules. A name and not the function, because threads share the rules.\n";
index += `@derive(Copy)\npub enum RuleCheck { Always, ${checks.map(checkName).join(", ")} }\n\n`;
index += "/// Whether the match of a pattern is reported.\n";
index +=
    "fn run_check(check: RuleCheck, h: [u8], caps: Vec<u64>, path: str, rule: PlanRule, mut out: MatchReport) -> bool {\n    match check {\n        .Always => true,\n";
for (const c of checks) index += `        .${checkName(c)} => ${c}(h, caps, path, rule, mut out),\n`;
index += "    }\n}\n";
write(path.join(core, "rules", "index.blood"), index);
for (const [name, p] of [
    ["recommend", presets[0]],
    ["canary", presets[1]],
]) {
    const own = p.rules.map((r) => "RULE_" + upper(rules.find((x) => x.id === r.meta.id)));
    const N = name.toUpperCase();
    write(
        path.join(core, "presets", `${name}.blood`),
        `${HEAD}.\nnamespace slcore\n\npub const PRESET_${N}_ID: str = ${str(p.meta.id)}\n\npub const PRESET_${N}: [u32; ${own.length}] = [\n${lines(own)}]\n`,
    );
}
console.log(rules.length, "rules", pats.length, "patterns", kws.length, "keywords", msgs.length, "messages");
