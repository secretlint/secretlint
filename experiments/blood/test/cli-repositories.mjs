import { compare } from "./cli.mjs";
const C = '{"rules":[{"id":"@secretlint/secretlint-rule-preset-canary"}]}',
    R = '{"rules":[{"id":"@secretlint/secretlint-rule-preset-recommend"}]}';
const U = JSON.stringify({
    rules: [
        { id: "@secretlint/secretlint-rule-preset-recommend" },
        {
            id: "@secretlint/secretlint-rule-pattern",
            options: {
                patterns: [
                    { name: "a", patterns: ["/\\bTODO\\(\\w+\\)/"] },
                    { name: "b", patterns: ["/[A-Z]{12,}_[0-9]{3,}/"] },
                    { name: "c", filePathGlobs: ["**/*.pem"] },
                ],
            },
        },
        { id: "@secretlint/secretlint-rule-filter-comments" },
    ],
});
let ok = 0,
    n = 0;
for (const c of { c: [C], r: [R], u: [U] }[process.argv[3]]) {
    n++;
    if (
        compare(process.argv[2], ["--format=json", "--secretlintrcJSON=" + c, "**/*"], {
            cwd: "/tmp/corpus/" + process.argv[2],
        })
    )
        ok++;
}
console.log(process.argv[2], process.argv[3], ok, "/", n);
