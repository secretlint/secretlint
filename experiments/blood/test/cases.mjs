// Runs all snapshot tests of secretlint against the Blood build, in the ways the test runner of secretlint uses.
import fs from "node:fs";
import path from "node:path";
const root = "/home/user/secretlint/packages/@secretlint/core/test/builtin/rules";
const P = "@secretlint/secretlint-rule-pattern",
    F = "@secretlint/secretlint-rule-";
const extra = [
    { id: F + "secret-number", as: P, options: { patterns: [{ name: "secret-number", pattern: "/SECRET \\d+/" }] } },
    {
        id: F + "secret-alphabet",
        as: P,
        options: { patterns: [{ name: "secret-alphabet", pattern: "/SECRET [a-zA-Z]/" }] },
    },
];
const cases = [];
for (const name of fs.readdirSync(root).sort()) {
    const dir = path.join(root, name, "snapshots");
    if (!fs.existsSync(dir)) continue;
    for (const c of fs.readdirSync(dir)) {
        const d = path.join(dir, c);
        if (!fs.statSync(d).isDirectory() || c.startsWith(".")) continue;
        let opts = {};
        const o = path.join(d, "options.ts");
        if (fs.existsSync(o)) opts = (await import(o)).options;
        const input = opts.inputFilePath ?? fs.readdirSync(d).find((f) => f.startsWith("input"));
        const rc = path.join(d, ".secretlintrc.json");
        const rules = fs.existsSync(rc)
            ? JSON.parse(fs.readFileSync(rc, "utf8")).rules
            : name === "filter-comments"
              ? [{ id: F + name, options: {} }, ...extra]
              : [{ id: F + name, options: {} }];
        cases.push({
            name: `${name}/${c}`,
            dir: d,
            file: path.join(d, input),
            path: path.join(d, input).replace(dir, "[SNAPSHOT]"),
            rules,
            locale: opts.locale ?? "en",
        });
    }
}
export { cases };
