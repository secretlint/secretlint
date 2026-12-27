// Runs all snapshot tests of secretlint against the Blood build, in the ways the test runner of secretlint uses.
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { isDeepStrictEqual } from "node:util";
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
let failed = 0;
for (const mode of [{}, { scan: true }, { scan: true, filter: true }]) {
    const inp = cases.map((c) => JSON.stringify({ ...c, ...mode })).join("\n") + "\n";
    const out = execFileSync(process.argv[2] ?? "/tmp/w/snap", { input: inp, maxBuffer: 1 << 30 })
        .toString()
        .split("\n");
    let ok = 0;
    cases.forEach((c, i) => {
        const want = JSON.parse(fs.readFileSync(path.join(c.dir, "output.json"), "utf8"));
        const { sourceContent: _sourceContent, ...w } = want;
        let got;
        try {
            got = JSON.parse(out[i]);
        } catch {
            got = out[i];
        }
        if (isDeepStrictEqual(got, w)) ok++;
        else if (failed++ < +(process.argv[3] ?? 8))
            console.log(
                "NG",
                c.name,
                "\n  got ",
                JSON.stringify(got)?.slice(0, 300),
                "\n  want",
                JSON.stringify(w).slice(0, 300),
            );
    });
    console.log(JSON.stringify(mode), ok, "/", cases.length);
}
