// In Chromium: the snapshot tests of the rules, and the same results as @secretlint/core
import { createRequire } from "node:module";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { isDeepStrictEqual } from "node:util";
import { cases } from "./cases.mjs";
const { chromium } = createRequire("/opt/")("playwright");
const T = { js: "text/javascript", wasm: "application/wasm", json: "application/json" };
const snaps = cases
    .filter((c) => !c.rules.some((r) => r.as))
    .map((c) => {
        const want = JSON.parse(fs.readFileSync(path.join(c.dir, "output.json"), "utf8"));
        return {
            name: c.name,
            path: c.path,
            rules: c.rules,
            locale: c.locale,
            binary: want.sourceContentType === "binary",
            b64: fs.readFileSync(c.file).toString("base64"),
            want,
        };
    });
const DIST = "/tmp/br2/dist";
const files = new Map(fs.readdirSync(DIST).map((name) => ["/" + name, fs.readFileSync(`${DIST}/${name}`)]));
const srv = http
    .createServer((q, r) => {
        const u = q.url;
        if (u.endsWith(".html")) {
            r.setHeader("content-type", "text/html");
            return r.end("<!doctype html><title>t</title>");
        }
        r.setHeader("content-type", T[u.split(".").pop()]);
        r.end(u === "/snaps.json" ? JSON.stringify(snaps.map(({ want: _want, ...x }) => x)) : files.get(u));
    })
    .listen(0);
const br = await chromium.launch();
const p = await br.newPage();
p.on("pageerror", (e) => console.log("page", e.message));
await p.goto(`http://localhost:${srv.address().port}/a.html`);
const got = await p.evaluate(async () => {
    for (const f of ["js-r", "js-c", "blood"]) await import("/" + f + ".js");
    const out = [];
    for (const c of await (await fetch("/snaps.json")).json()) {
        try {
            const bytes = Uint8Array.from(atob(c.b64), (x) => x.charCodeAt(0));
            const l = await bloodAny({ config: { rules: c.rules }, locale: c.locale });
            out.push(
                l.lintSource({
                    content: c.binary ? bytes : new TextDecoder().decode(bytes),
                    filePath: c.path,
                    contentType: c.binary ? "binary" : "text",
                }),
            );
            l.close();
        } catch (e) {
            out.push({ error: String(e) });
        }
    }
    return out;
});
let ok = 0;
snaps.forEach((s, i) => {
    const { sourceContent: _sourceContent, ...w } = s.want;
    if (isDeepStrictEqual(got[i], w)) ok++;
    else console.log("NG", s.name, JSON.stringify(got[i]).slice(0, 300), JSON.stringify(w).slice(0, 300));
});
console.log("snapshots in the browser", ok, "/", snaps.length, "of", cases.length);
const r = await p.evaluate(async () => {
    const r = {};
    const N = (x) =>
        JSON.stringify({
            ...x,
            messages: x.messages.map(({ data: _data, ...m }) =>
                Object.entries(m)
                    .filter(([, v]) => v !== undefined)
                    .sort(),
            ),
        });
    for (const [n, js, bl, o] of [
        ["fix", jsC, bloodC, {}],
        ["fix", jsC, bloodC, { locale: "ja", maskSecrets: true }],
        ["react", jsC, bloodC, { maskSecrets: true }],
        ["vscode", jsC, bloodC, { maskSecrets: true }],
        ["fix", jsR, bloodR, { maskSecrets: true }],
        ["react", jsR, bloodR, { maskSecrets: true }],
        ["vscode", jsR, bloodR, { maskSecrets: true }],
    ]) {
        const d = await (await fetch("/" + n + ".json")).json();
        const a = js(o),
            b = await bl(o);
        let diff = 0,
            f = 0;
        const ex = [];
        for (const [path, text] of d)
            for (const t of n === "fix" ? [text, "\ufeff" + text, text + "😀\ud800" + text] : [text]) {
                const x = await a({ content: t, filePath: path }),
                    y = b.lintSource({ content: t, filePath: path });
                f += x.messages.length;
                const u = N({ ...x, sourceContent: undefined }).replaceAll("\\ud800", "\ufffd"),
                    v = N(y);
                if (u !== v) {
                    diff++;
                    if (ex.length < 2) ex.push([path, t.charCodeAt(0), u.slice(0, 500), v.slice(0, 500)]);
                }
            }
        r[n + " " + (js === jsC ? "canary" : "recommend") + JSON.stringify(o)] = {
            files: d.length,
            findings: f,
            diff,
            ex,
        };
    }
    return r;
});
console.log(JSON.stringify(r, null, 1));
await br.close();
srv.close();
