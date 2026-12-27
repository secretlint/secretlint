import { compare } from "./cli.mjs";
let n = 0,
    ok = 0;
const t = (...a) => {
    n++;
    if (compare(...a)) ok++;
};
const R = '{"rules":[{"id":"@secretlint/secretlint-rule-preset-recommend"}]}',
    C = '{"rules":[{"id":"@secretlint/secretlint-rule-preset-canary"}]}';
for (const f of [
    "checkstyle",
    "compact",
    "github",
    "jslint-xml",
    "junit",
    "pretty-error",
    "stylish",
    "tap",
    "unix",
    "json",
    "mask-result",
    "table",
])
    for (const c of [R, C]) t("fix", ["--format", f, "--secretlintrcJSON", c, "**/*"], { cwd: "/tmp/fix" });
for (const x of ["--no-color", "--no-terminalLink", "--no-maskSecrets", "--locale=ja", "--no-gitignore"])
    t("fix", [x, "--format=json", "**/*"], { cwd: "/tmp/fix" });
t("fix", ["--locale=ja", "**/*"], { cwd: "/tmp/fix" });
for (const r of ["react", "vscode"])
    for (const c of [R, C]) t(r, ["--format=json", "--secretlintrcJSON", c, "**/*"], { cwd: "/tmp/corpus/" + r });
console.log(ok, "/", n);
