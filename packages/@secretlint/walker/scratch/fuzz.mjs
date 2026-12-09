import picomatch from "picomatch";
import { compileIncludeGlob } from "../src/include-glob.ts";
const tokens =
    (
        process.env.TOKENS ??
        "a,b,.,/,*,**,?,[ab],[^a],[a-c],{a,b},{a,},{x,{a,b}},{a/b,c},@(a|b),*(a|b),+(a),?(a),{1..3},**/,/**,[[:alpha:]]"
    ).split(";").length > 1
        ? process.env.TOKENS.split(";")
        : [
              "a",
              "b",
              ".",
              "/",
              "*",
              "**",
              "?",
              "[ab]",
              "[^a]",
              "[a-c]",
              "{a,b}",
              "{a,}",
              "{x,{a,b}}",
              "{a/b,c}",
              "@(a|b)",
              "*(a|b)",
              "+(a)",
              "?(a)",
              "{1..3}",
              "**/",
              "/**",
              "[[:alpha:]]",
              "1",
          ];
const extra = process.env.EXTRA ? process.env.EXTRA.split(";") : [];
const T = tokens.concat(extra);
const pathChars = ["a", "b", ".", "/", "x", "1", "2", "ab", "a/b", "[ab]", "[param]", "[a]", "(", "(group)", ")"];
let seed = Number(process.env.SEED ?? 1);
const rnd = (n) => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed % n;
};
let diffs = 0,
    total = 0;
const shown = new Set();
for (let i = 0; i < Number(process.env.N ?? 3000); i++) {
    let p = "";
    const len = 1 + rnd(5);
    for (let k = 0; k < len; k++) p += T[rnd(T.length)];
    let pm, own;
    try {
        pm = picomatch(p, { dot: true });
    } catch {
        continue;
    }
    own = compileIncludeGlob(p);
    for (let j = 0; j < 40; j++) {
        let s = "";
        const l = 1 + rnd(6);
        for (let k = 0; k < l; k++) s += pathChars[rnd(pathChars.length)];
        s = s.replace(/\/+/g, "/").replace(/^\/|\/$/g, "");
        if (!s) continue;
        if (s.split("/").some((x) => x === "." || x === "..")) continue;
        total++;
        const a = pm(s),
            b = own(s);
        if (a !== b) {
            diffs++;
            if (shown.size < 25 && !shown.has(p)) {
                shown.add(p);
                console.log("DIFF", JSON.stringify(p), JSON.stringify(s), "pm", a, "own", b);
            }
        }
    }
}
console.log("diffs", diffs, "of", total);
