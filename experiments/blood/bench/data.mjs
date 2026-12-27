import fs from "node:fs";
import path from "node:path";
const walk = (d, o = []) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
        const p = path.join(d, e.name);
        if (e.isDirectory()) walk(p, o);
        else if (e.isFile()) o.push(p);
    }
    return o;
};
const load = (d, f = () => true) =>
    walk(d)
        .sort()
        .filter(f)
        .map((p) => [p, fs.readFileSync(p)])
        .filter(([, b]) => !b.subarray(0, 8000).includes(0))
        .map(([p, b]) => [p, b.toString("utf8").replace(/^\ufeff/, "")]);
fs.writeFileSync("dist/react.json", JSON.stringify(load("/tmp/corpus/react/packages")));
fs.writeFileSync("dist/fix.json", JSON.stringify(load("/tmp/fz2", (p) => +p.split("/")[3] < 10)));
let i = 0;
fs.writeFileSync("dist/vscode.json", JSON.stringify(load("/tmp/corpus/vscode/src", () => i++ % 3 === 0)));
