// Speed in Chromium: the first result, all files one after another, and memory of the page
import { createRequire } from "node:module";
import http from "node:http";
import fs from "node:fs";
const { chromium } = createRequire("/opt/")("playwright");
const T = { js: "text/javascript", wasm: "application/wasm", json: "application/json" };
const DIST = "/tmp/br2/dist";
const files = new Map(fs.readdirSync(DIST).map((name) => ["/" + name, fs.readFileSync(`${DIST}/${name}`)]));
const srv = http
    .createServer((q, r) => {
        const u = q.url;
        r.setHeader("cache-control", "no-store");
        if (u.endsWith(".html")) {
            r.setHeader("content-type", "text/html");
            return r.end("<!doctype html><title>t</title>");
        }
        r.setHeader("content-type", T[u.split(".").pop()]);
        r.end(files.get(u));
    })
    .listen(0);
const base = `http://localhost:${srv.address().port}`;
const br = await chromium.launch();
const med = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
const out = { version: br.version(), cold: {}, speed: {} };
for (const pre of ["R", "C"]) {
    const t = { js: [], blood: [] };
    for (let k = 0; k < 15; k++)
        for (const w of k % 2 ? ["js", "blood"] : ["blood", "js"]) {
            const c = await br.newContext();
            const p = await c.newPage();
            await p.goto(base + "/a.html");
            t[w].push(
                await p.evaluate(
                    async ([w, pre]) => {
                        const t = performance.now();
                        const o = { maskSecrets: true };
                        let l;
                        if (w === "js") {
                            await import(pre === "R" ? "/js-r.js" : "/js-c.js");
                            l = globalThis["js" + pre](o);
                        } else {
                            await import("/blood.js");
                            l = (await globalThis["blood" + pre](o)).lintSource;
                        }
                        const r = await l({
                            content: 'const token = "ghp_' + 'pTcLimRGdyP5a3m4dcnYQCBhNQzdYj2CUaNM";\n',
                            filePath: "/a.js",
                        });
                        if (r.messages.length !== 1) throw Error("no message");
                        return performance.now() - t;
                    },
                    [w, pre],
                ),
            );
            await c.close();
        }
    out.cold[pre] = { js: med(t.js), blood: med(t.blood) };
}
const p = await br.newPage();
await p.goto(base + "/a.html");
out.speed = await p.evaluate(async () => {
    for (const f of ["js-r", "js-c", "blood"]) await import("/" + f + ".js");
    const r = {};
    const med = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
    const o = { maskSecrets: true };
    for (const pre of ["R", "C"]) {
        const js = globalThis["js" + pre](o),
            bl = (await globalThis["blood" + pre](o)).lintSource;
        for (const n of ["react", "vscode"]) {
            const d = await (await fetch("/" + n + ".json")).json();
            const t = { js: [], blood: [] };
            for (let k = 0; k < 11; k++)
                for (const w of k % 2 ? ["js", "blood"] : ["blood", "js"]) {
                    const s = performance.now();
                    if (w === "blood") for (const [filePath, content] of d) bl({ content, filePath });
                    else for (const [filePath, content] of d) await js({ content, filePath });
                    t[w].push(performance.now() - s);
                }
            r[n + " " + pre] = {
                files: d.length,
                mchars: d.reduce((s, x) => s + x[1].length, 0) / 1e6,
                js: med(t.js),
                blood: med(t.blood),
                jsFirst: t.js[0],
                bloodFirst: t.blood[0],
            };
        }
        const one = await (await fetch("/react.json")).json();
        for (const [label, len] of [
            ["3 KB", 3000],
            ["100 KB", 100000],
        ]) {
            let s = "";
            for (const [, x] of one) {
                if (s.length >= len) break;
                s += x;
            }
            s = s.slice(0, len);
            const reps = len < 1e4 ? 2000 : 200;
            const t = { js: [], blood: [] };
            for (let k = 0; k < 7; k++)
                for (const w of ["js", "blood"]) {
                    const a = performance.now();
                    for (let i = 0; i < reps; i++)
                        if (w === "js") await js({ content: s + i, filePath: "/a.js" });
                        else bl({ content: s + i, filePath: "/a.js" });
                    t[w].push((performance.now() - a) / reps);
                }
            r[label + " " + pre] = { js: med(t.js), blood: med(t.blood) };
        }
    }
    return r;
});
console.log(JSON.stringify(out, null, 1));
fs.writeFileSync("/tmp/b/browser2.json", JSON.stringify(out, null, 1));
await br.close();
srv.close();
