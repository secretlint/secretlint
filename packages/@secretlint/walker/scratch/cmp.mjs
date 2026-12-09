import picomatch from "picomatch";
import { compileIncludeGlob } from "../src/include-glob.ts";
const cases = [
    ["(group)/a.ts", "(group)/a.ts"],
    ["(group)/a.ts", "group/a.ts"],
    ["@(a|b).ts", "a.ts"],
    ["!(a).ts", "b.ts"],
    ["!(a).ts", "a.ts"],
    ["+(a).ts", "aa.ts"],
    ["*(a|b).ts", "abab.ts"],
    ["?(a).ts", ".ts"],
    ["{1..3}.ts", "2.ts"],
    ["{a..c}.ts", "b.ts"],
    ["{a,b{c,d}}.ts", "bd.ts"],
    ["{a}.ts", "{a}.ts"],
    ["{a}.ts", "a.ts"],
    ["{,a}.ts", ".ts"],
    ["*.{ts}", "x.ts"],
    ["[^a].ts", "/.ts"],
    ["x[^a]y", "x/y"],
    ["x?y", "x/y"],
    ["[[:alpha:]].ts", "b.ts"],
    ["?.ts", "é.ts"],
    ["?.ts", "😀.ts"],
    ["*", "a/b"],
    ["**", "a/b"],
    ["a/**", "a"],
    ["a/**/b", "a/b"],
    ["**/.git/*", ".git/x"],
    ["*.ts", ".a.ts"],
    ["a**", "ab/c"],
    ["**a", "x/ya"],
    ["a/**b", "a/x/b"],
    ["a/b**", "a/bc"],
    ["$a.ts", "$a.ts"],
    ["a+b.ts", "a+b.ts"],
    ["a|b", "a"],
    ["a|b", "a|b"],
    ["^a", "^a"],
    ["a.b", "axb"],
    ["[]]", "]"],
    ["foo/*/bar", "foo/x/bar"],
    ["a/*.ts", "a/.b.ts"],
    ["a/[.]b", "a/.b"],
    ["**/*.js", "a/.b/c.js"],
    ["**/{a,b}/**", "x/a/y"],
    ["{**/a,b}", "x/a"],
    ["{a/,}b", "a/b"],
    ["**/*.{js,ts}", "src/x/y.ts"],
    ["src/**/*.{js,ts}", "src/y.js"],
    ["**/*.{js,ts}", "y.jsx"],
    ["*.@(js|ts)", "a.ts"],
    ["{a,b}/**", "b"],
    ["{a,b}/**", "b/c/d"],
];
let diff = 0;
for (const [p, s] of cases) {
    const a = picomatch(p, { dot: true })(s);
    const b = compileIncludeGlob(p)(s);
    if (a !== b) {
        diff++;
        console.log("DIFF", JSON.stringify(p), JSON.stringify(s), "pm", a, "own", b);
    }
}
console.log("diffs", diff, "/", cases.length);
