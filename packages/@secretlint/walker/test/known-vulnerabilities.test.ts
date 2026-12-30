import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { compileGitignore } from "../src/gitignore.js";
import { compileGlobPattern, expandBraces, GlobPatternError } from "../src/glob-pattern.js";
import { walkSync, type WalkOptions } from "../src/index.js";

/**
 * The inputs of the published vulnerabilities of other glob libraries, run against this package.
 *
 * Each case has the id of the advisory (https://osv.dev/vulnerability/<id>), so the list can be compared
 * with the advisories of minimatch, glob, brace-expansion, picomatch, micromatch, braces and glob-parent
 * when new ones are published. Most of them are a denial of service: an input for which the time or the memory
 * grows exponentially. Such a case passes when the result comes within {@link TIME_LIMIT},
 * which is far more than this package needs and far less than what the vulnerable library took.
 */
const TIME_LIMIT = 5000;

const repeat = (text: string, count: number): string => text.repeat(count);

/** The result of `action`, or the code of the error when the pattern is over a limit */
const resultOf = <T>(action: () => T): T | string => {
    try {
        return action();
    } catch (error) {
        if (error instanceof GlobPatternError) return error.code;
        throw error;
    }
};

const glob = (pattern: string, target: string, dot: boolean = true): boolean | string => {
    return resultOf(() => compileGlobPattern(pattern, { dot })(target));
};

const braces = (pattern: string): number | string => resultOf(() => expandBraces(pattern).length);

const ignores = (rules: string, target: string): boolean => compileGitignore([rules]).test(target).ignored;

type Case = { id: string; title: string; run: () => unknown; expected: unknown };

const itIsFast = (cases: Case[]): void => {
    for (const { id, title, run, expected } of cases) {
        it(`${id}: ${title}`, () => {
            const start = performance.now();
            const actual = run();
            const time = performance.now() - start;
            expect(actual).toEqual(expected);
            expect(time).toBeLessThan(TIME_LIMIT);
        });
    }
};

describe("known vulnerabilities of glob libraries", () => {
    describe("glob patterns: time of a match", () => {
        const longName = repeat("a", 255);
        itIsFast([
            {
                id: "GHSA-3ppc-4f35-3m26 (CVE-2026-26996, minimatch)",
                title: "many `*` before a character that the name does not have",
                run: () => [
                    glob(`${repeat("*", 34)}X***`, longName),
                    glob(`${repeat("*", 4000)}X`, longName),
                    glob(`${repeat("*a", 500)}b`, longName),
                ],
                expected: [false, false, false],
            },
            {
                id: "GHSA-7r86-cg39-jmmj (CVE-2026-27903, minimatch)",
                title: "many `**` that are not next to each other",
                run: () => [
                    glob(`${repeat("**/a/", 13)}b`, `${repeat("a/", 30)}c`),
                    glob(`${repeat("**/a/", 800)}b`, `${repeat("a/", 1000)}c`),
                    glob(`${repeat("**/*a*a*b/", 300)}b`, `${repeat(`${repeat("a", 100)}/`, 40)}c`),
                ],
                expected: [false, false, false],
            },
            {
                id: "GHSA-23c5-xmqv-rm74 (CVE-2026-27904, minimatch)",
                title: "`*(...)` and `+(...)` in each other",
                run: () => [
                    glob("*(*(*(a|b)))", `${repeat("a", 5000)}z`),
                    glob("*(*(*(*(a|b))))", `${repeat("a", 5000)}z`),
                    glob("+(+(+(a|b)))", `${repeat("a", 5000)}z`),
                    glob("*(*(*(a|b)))", repeat("ab", 2500)),
                ],
                expected: [false, false, false, true],
            },
            {
                id: "GHSA-c2c7-rcm5-vvqj (CVE-2026-33671, picomatch)",
                title: "`+(...)` with alternatives that match the same text",
                run: () =>
                    ["+(a|aa)", "+(*|?)", "+(+(a))", "*(+(a))", "+(+(+(a)))"].map((pattern) => [
                        glob(pattern, `${repeat("a", 5000)}z`),
                        glob(pattern, repeat("a", 5000)),
                    ]),
                expected: [
                    [false, true],
                    [true, true],
                    [false, true],
                    [false, true],
                    [false, true],
                ],
            },
            {
                id: "GHSA-53pm-wgxf-c6qf (CVE-2026-132276, wcmatch)",
                title: "a usual pattern with some `*`, and a long name that the writer of the files chose",
                run: () => [
                    glob("*_*_*_*_*_*_*_*.csv", repeat("_", 100_000)),
                    ignores("*_*_*_*_*_*_*_*.csv", repeat("_", 100_000)),
                ],
                expected: [false, false],
            },
            {
                id: "GHSA-5fhc-4v76-7q52 (CVE-2026-141598, wcmatch)",
                title: "a usual pattern with some `**`, and a long path that the writer of the files chose",
                run: () => [
                    glob("**/src/**/test/**/x/**/y/**/*.py", `${repeat("src/test/x/", 30_000)}a.js`),
                    ignores("**/src/**/test/**/x/**/y/**/*.py", `${repeat("src/test/x/", 30_000)}a.js`),
                ],
                expected: [false, false],
            },
            {
                id: "GO-2022-0522 (CVE-2022-30632, Go path/filepath)",
                title: "a path and a pattern with many separators do not use up the stack",
                run: () => [
                    glob("**/*.js", `${repeat("a/", 200_000)}b.js`),
                    glob(`${repeat("a/", 2000)}*`, `${repeat("a/", 2000)}b`),
                    glob(repeat("/", 4000), "a"),
                    ignores(`${repeat("a/", 100_000)}b`, `${repeat("a/", 100_000)}b`),
                    ignores(`${repeat("**/", 100_000)}b`, `${repeat("a/", 100_000)}c`),
                ],
                expected: [true, true, false, true, false],
            },
        ]);
    });

    describe("glob patterns: time and size of a compile", () => {
        itIsFast([
            {
                id: "GHSA-g3hv-75wg-m249 (CVE-2026-118764, minimatch)",
                title: "each `**/..` does not double the patterns",
                run: () => {
                    const pattern = Array.from({ length: 200 }, (_, index) => `**/../x${index}/y${index}`).join("/");
                    return glob(pattern, "x0/y0/x1/y1");
                },
                expected: false,
            },
            {
                id: "GHSA-cf2h-pxjq-68xw (CVE-2026-140008, minimatch)",
                title: "a pattern of many segments that are only `*`",
                run: () => glob(`${repeat("*/", 2047)}*`, `${repeat("a/", 2047)}a`),
                expected: true,
            },
            {
                id: "GHSA-p9q2-3w37-w9wr (CVE-2026-162207, minimatch)",
                title: "braces before many segments with wildcards",
                run: () => {
                    const words = Array.from({ length: 40 }, (_, index) => `w${index}`).join(",");
                    return [
                        glob(`{${words}}/${repeat("*a/", 8)}*`, "w1/a/a/a/a/a/a/a/a/b"),
                        glob(`{a..z}{a..z}/${repeat("+(x|*y)/", 8)}*`, "aa/x/x/x/x/x/x/x/x/q"),
                        // Too many states: an error, not a long compile
                        glob(`{1..1024}${repeat("/+(a|b*)", 30)}`, "5/a"),
                    ];
                },
                expected: [true, true, "PATTERN_TOO_COMPLEX"],
            },
            {
                id: "GHSA-hxm2-r34f-qmc5 (CVE-2016-10540, minimatch)",
                title: "a class that is not closed, with many `\\` or many `[`",
                run: () => [
                    glob(`[!${repeat("\\", 4000)}A`, "foo"),
                    glob(repeat("[", 4000), "foo"),
                    glob(repeat("[[:alpha:", 450), "foo"),
                    ignores(`[!${repeat("\\", 1_000_000)}A`, "foo"),
                    ignores(repeat("[", 100_000), "foo"),
                    ignores(`${repeat("[a-", 100_000)}]`, "foo"),
                ],
                expected: [false, false, false, false, false, false],
            },
            {
                id: "GHSA-ww39-953v-wcq6, GHSA-cj88-88mr-972w (CVE-2020-28469, CVE-2021-35065, glob-parent)",
                title: "an open `{` or `(` before many `/`",
                run: () => [
                    glob(`{${repeat("/", 4000)}`, "a"),
                    glob(`${repeat("(", 4000)}/`, "a"),
                    walkSync({ cwd: os.tmpdir(), patterns: [`no-such-directory-of-walker/{${repeat("/", 4000)}`] }),
                ],
                expected: [false, false, []],
            },
        ]);
    });

    describe("glob patterns: braces", () => {
        itIsFast([
            {
                id: "GHSA-832h-xg76-4gv6 (CVE-2017-18077, brace-expansion)",
                title: "many `,` before a line break",
                run: () => braces(`{${repeat(",", 4000)}\n}`),
                expected: 1,
            },
            {
                id: "GHSA-f8q6-p94x-37v3, GHSA-v6h2-p8h4-qcjw (CVE-2022-3517, CVE-2025-5889, minimatch, brace-expansion)",
                title: "braces that are not closed, and `{a}` many times before `,b}`",
                run: () => [
                    braces(repeat("{a,", 1300)),
                    braces(`${repeat("$", 4000)}{a,b}`),
                    braces(`${repeat("{a}", 1000)},b}`),
                ],
                expected: [1, 1, 2],
            },
            {
                id: "GHSA-f886-m6hf-6m8v (CVE-2026-33750, brace-expansion)",
                title: "a sequence with the step 0 ends",
                run: () => [expandBraces("{1..2..0}"), expandBraces("{a..c..0}"), expandBraces("{1..2..-0}")],
                expected: [
                    ["1", "2"],
                    ["a", "b", "c"],
                    ["1", "2"],
                ],
            },
            {
                id: "GHSA-jxxr-4gwj-5jf2 (CVE-2026-45149, brace-expansion)",
                title: "a large sequence is an error before it is built",
                run: () => [
                    braces("{1..10000000}"),
                    braces(`{1..${repeat("9", 400)}}`),
                    braces("{1..1000}{1..1000}"),
                    braces(`{-${repeat("9", 300)}..${repeat("9", 300)}..${repeat("9", 300)}}`),
                ],
                expected: ["TOO_MANY_BRACE_EXPANSIONS", "TOO_MANY_BRACE_EXPANSIONS", "TOO_MANY_BRACE_EXPANSIONS", 3],
            },
            {
                id: "GHSA-7h2j-956f-4vf2 (CVE-2026-25547, @isaacs/brace-expansion)",
                title: "sequences next to each other multiply",
                run: () => [braces(repeat("{0..99}", 5)), braces(repeat("{0..1}", 500))],
                expected: ["TOO_MANY_BRACE_EXPANSIONS", "TOO_MANY_BRACE_EXPANSIONS"],
            },
            {
                id: "GHSA-3jxr-9vmj-r5cp (CVE-2026-13149, brace-expansion)",
                title: "many `{}` that do not expand",
                run: () => [braces(`a${repeat("{},", 30)}`), braces(`a${repeat("{},", 1300)}`)],
                expected: [1, 1],
            },
            {
                id: "GHSA-mh99-v99m-4gvg, GHSA-rgw5-rvv9-x895 (CVE-2026-14257, CVE-2026-69152, brace-expansion)",
                title: "the length of all expanded patterns is limited, not only their number",
                run: () => [
                    braces(repeat("{a,b}", 800)),
                    braces(`${repeat("{a,b}", 10)}${repeat("x", 4000)}`),
                    braces(`{${repeat(`${repeat("{a,b}", 9)},`, 80)}z}`),
                    braces(`{1..1024}${repeat("x", 4000)}`),
                ],
                expected: [
                    "TOO_MANY_BRACE_EXPANSIONS",
                    "TOO_MANY_BRACE_EXPANSIONS",
                    "TOO_MANY_BRACE_EXPANSIONS",
                    "TOO_MANY_BRACE_EXPANSIONS",
                ],
            },
            {
                id: "GHSA-6j4f-fj2g-mc7p, GHSA-qhr7-859c-m2p7 (CVE-2026-102276, CVE-2026-102278, brace-expansion)",
                title: "many groups and deep braces do not use up the stack",
                run: () => [
                    braces(`{${repeat("{a},", 1000)}b}`),
                    braces(`${repeat("{a,", 1300)}z${repeat("}", 1300)}`),
                    braces(`${repeat("{", 2000)}a,b${repeat("}", 2000)}`),
                ],
                expected: [2, "BRACES_TOO_DEEP", "BRACES_TOO_DEEP"],
            },
            {
                id: "GHSA-q2hr-2g5m-vwhr (CVE-2026-102277, brace-expansion)",
                title: "`{a}` before many `}` and `,z}`",
                run: () => braces(`{a}${repeat("}", 4000)},z}`),
                expected: 2,
            },
            {
                id: "GHSA-grv7-fg5c-xmjg, GHSA-952p-6rrq-rcjv, GHSA-cwfw-4gq5-mrqx (CVE-2024-4068, CVE-2024-4067, CVE-2018-1109, braces, micromatch)",
                title: "braces without a pair",
                run: () => [
                    braces(repeat("{", 4096)),
                    braces(repeat("{a,{", 1000)),
                    braces(`{${repeat("a", 4000)}`),
                    braces(`${repeat("{a..", 1000)}${repeat("}", 1000)}`),
                ],
                expected: [1, 1, 1, 1],
            },
        ]);
    });

    describe("names that are also properties of every object", () => {
        const names = ["constructor", "__proto__", "toString", "hasOwnProperty", "valueOf", "prototype"];

        it("GHSA-3v7f-55p6-f55p (CVE-2026-33672, picomatch): `[[:name:]]` is a class only for the names of POSIX", () => {
            for (const name of names) {
                for (const target of ["f", "a", "1", "n", name]) {
                    expect(glob(`[[:${name}:]]`, target), `${name} ${target}`).toBe(false);
                    expect(ignores(`[[:${name}:]]`, target), `${name} ${target}`).toBe(false);
                }
            }
            expect(glob("[[:alpha:]]", "f")).toBe(true);
            expect(ignores("[[:alpha:]]", "f")).toBe(true);
        });

        it("GHSA-3924-r96c-gp9w (CVE-2026-141514, minimatch): an option on the prototype does not change a later matcher", () => {
            const options = JSON.parse('{"__proto__":{"dot":true,"ignoreCase":true}}');
            expect(compileGlobPattern("*", options)(".env")).toBe(false);
            expect(compileGlobPattern("*")(".env")).toBe(false);
            expect(compileGitignore(["A"], options).test("a").ignored).toBe(false);
            expect(compileGitignore(["A"]).test("a").ignored).toBe(false);
        });

        it("matches them as any other name", () => {
            for (const name of names) {
                expect(glob(name, name)).toBe(true);
                expect(glob(`{${name},x}`, name)).toBe(true);
                expect(glob("*", name)).toBe(true);
                expect(ignores(name, name)).toBe(true);
                expect(ignores(`*.${name}`, `a.${name}`)).toBe(true);
                expect(ignores("other", name)).toBe(false);
            }
        });
    });

    describe("the character U+0000", () => {
        // CVE-2019-15845 (Ruby `File.fnmatch`): a name was compared only up to U+0000, so `a.txt\0.png` was `a.txt`
        it("CVE-2019-15845 (Ruby): a path is compared as a whole", () => {
            expect(glob("*.txt", "a.txt\0.png")).toBe(false);
            expect(glob("*.png", "a.txt\0.png")).toBe(true);
            expect(ignores("*.txt", "a.txt\0.png")).toBe(false);
            expect(ignores("secret\0x", "secret")).toBe(false);
            expect(ignores("a\0*", "a")).toBe(false);
        });

        it("is an error in a glob pattern", () => {
            expect(glob("a\0b", "a")).toBe("CONTROL_CHARACTER");
            expect(glob("*.txt\0.png", "a.txt")).toBe("CONTROL_CHARACTER");
        });
    });

    describe("walk", () => {
        const directories: string[] = [];
        const createTree = (files: Record<string, string>, links: Record<string, string> = {}): string => {
            const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "walker-known-")));
            directories.push(root);
            for (const [file, content] of Object.entries(files)) {
                fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
                fs.writeFileSync(path.join(root, file), content);
            }
            for (const [link, target] of Object.entries(links)) {
                fs.mkdirSync(path.dirname(path.join(root, link)), { recursive: true });
                fs.symlinkSync(target, path.join(root, link));
            }
            return root;
        };
        const walkFrom = (root: string, options: Partial<WalkOptions>): string[] => {
            const cwd = options.cwd ?? root;
            return walkSync({ dot: true, ...options, cwd })
                .map((file) => path.posix.relative(root.replaceAll("\\", "/"), file))
                .sort();
        };
        afterAll(() => {
            for (const directory of directories) fs.rmSync(directory, { recursive: true, force: true });
        });
        // Windows does not allow most of these characters in a name
        const itOnPosix = process.platform === "win32" ? it.skip : it;

        // GHSA-c6wh-w8c3-cv3g (glob): the directory to search was pasted into a pattern, so its braces were expanded
        // and the `ignore` patterns did not match. GHSA-c859-jr93-m5j4 (minimatch): `escape()` left `!`, `#` and `\`.
        itOnPosix(
            "GHSA-c6wh-w8c3-cv3g, GHSA-c859-jr93-m5j4 (CVE-2026-144291, CVE-2026-140006, glob, minimatch): " +
                "glob characters in the name of a directory are not read as a pattern",
            () => {
                for (const name of ["x{7,8}", "[a]", "a*b", "!neg", "#hash", "a?b", "+(a)", " sp ", "{", "[", "**"]) {
                    const root = createTree({
                        [`${name}/skip.log`]: "",
                        [`${name}/keep.js`]: "",
                        [`${name}/.gitignore`]: "*.log\n",
                        [`${name}/sub/x.log`]: "",
                        [`${name}/sub/y.js`]: "",
                        [`${name}/sub/z.js`]: "",
                    });
                    const inDirectory = [`${name}/.gitignore`, `${name}/keep.js`, `${name}/sub/z.js`];
                    // The working directory has the name: the rules, the exclusion and the glob are read from it
                    expect(
                        walkFrom(root, {
                            cwd: path.join(root, name),
                            patterns: ["**/*", "!**/y.js"],
                            ignoreRules: [["/skip.log", "sub/*.log"]],
                        }),
                        name,
                    ).toEqual(inDirectory.sort());
                    // A directory below the working directory has the name: its ignore file is read
                    expect(
                        walkFrom(root, { patterns: ["**/*", "!**/y.js"], ignoreFileNames: [".gitignore"] }),
                        name,
                    ).toEqual(inDirectory.sort());
                    // The path of the directory is given
                    expect(
                        walkFrom(root, { patterns: [name], noGlob: true, ignoreFileNames: [".gitignore"] }),
                        name,
                    ).toEqual([...inDirectory, `${name}/sub/y.js`].sort());
                }
            },
        );

        // Not an advisory of another library: when a path that exists was read as a path before it was read
        // as a glob, the writer of the files could make a glob select one file and nothing else.
        itOnPosix("a file with the name of a glob pattern does not change what the pattern selects", () => {
            const select = (files: Record<string, string>, patterns: string[]): string[] => {
                return walkFrom(createTree(files), { patterns });
            };
            expect(select({ "**/*": "", "src/secret.js": "", "a.js": "" }, ["**/*"])).toEqual([
                "**/*",
                "a.js",
                "src/secret.js",
            ]);
            expect(select({ "*.js": "", "secret.js": "" }, ["*.js"])).toEqual(["*.js", "secret.js"]);
            expect(select({ "src/{a,b}.js": "", "src/a.js": "", "src/b.js": "" }, ["src/{a,b}.js"])).toEqual([
                "src/a.js",
                "src/b.js",
            ]);
            expect(select({ "src/[ab].js": "", "src/a.js": "" }, ["src/[ab].js"])).toEqual(["src/a.js"]);
            // Only exclusions: all other files are selected
            // The file with the name of the exclusion is in a directory `fixtures` too
            expect(
                select({ "!**/fixtures/**": "", "src/secret.js": "", "fixtures/a": "" }, ["!**/fixtures/**"]),
            ).toEqual(["src/secret.js"]);
            expect(select({ "!secret.js": "", "secret.js": "", "a.js": "" }, ["!secret.js"])).toEqual([
                "!secret.js",
                "a.js",
            ]);
        });

        it("GHSA-qxr8-q827-836c (CVE-2026-137196, glob): an exclusion has the limits of a pattern", () => {
            const root = createTree({ "a.js": "" });
            for (const pattern of ["!{1..5000}.js", `!${repeat("{a,b}", 800)}`, `!${repeat("a", 5000)}*`]) {
                expect(() => walkSync({ cwd: root, patterns: ["**/*", pattern] }), pattern).toThrow(GlobPatternError);
            }
        });

        it("selects files with the names of the properties of every object", () => {
            const root = createTree({
                "__proto__/constructor": "",
                "constructor/toString": "",
                hasOwnProperty: "",
                "valueOf.__proto__": "",
                keep: "",
            });
            expect(walkFrom(root, {})).toEqual([
                "__proto__/constructor",
                "constructor/toString",
                "hasOwnProperty",
                "keep",
                "valueOf.__proto__",
            ]);
            expect(walkFrom(root, { ignoreRules: [["__proto__", "*.__proto__", "toString"]] })).toEqual([
                "hasOwnProperty",
                "keep",
            ]);
            expect(walkFrom(root, { skipDirectoryNames: ["constructor"], skipFileNames: ["hasOwnProperty"] })).toEqual([
                "__proto__/constructor",
                "keep",
                "valueOf.__proto__",
            ]);
            expect(walkFrom(root, { patterns: ["{__proto__,constructor}/*", "*.__proto__"] })).toEqual([
                "__proto__/constructor",
                "constructor/toString",
                "valueOf.__proto__",
            ]);
        });

        it("CVE-2019-15845 (Ruby): a path with U+0000 selects nothing, and a rule with it ignores nothing", () => {
            const root = createTree({ a: "" });
            expect(walkFrom(root, { patterns: ["a\0b"] })).toEqual([]);
            expect(walkFrom(root, { patterns: ["a\0"], noGlob: true })).toEqual([]);
            expect(walkFrom(root, { ignoreRules: [["a\0", "\0"]], skipFileNames: ["a\0"] })).toEqual(["a"]);
            expect(() => walkFrom(root, { patterns: ["*\0"] })).toThrow(GlobPatternError);
        });

        // Git does not follow a link for `.gitignore` since 2.32 (the same change as for CVE-2021-21300's `.gitattributes`):
        // a link in a repository could make a tool read any file, or a file without an end
        itOnPosix("does not read an ignore file that is a link, a directory, or a pipe", () => {
            const root = createTree(
                { "a.js": "", "sub/b.js": "", "evil-rules": "*\n", "dir/.gitignore/x": "", "dir/c.js": "" },
                { ".gitignore": "/dev/zero", "sub/.gitignore": "../evil-rules" },
            );
            expect(walkFrom(root, { ignoreFileNames: [".gitignore"], followSymlinks: false })).toEqual([
                "a.js",
                "dir/.gitignore/x",
                "dir/c.js",
                "evil-rules",
                "sub/b.js",
            ]);
        });

        // CVE-2022-30632 and CVE-2022-30630 are a deep path. A link to itself and a link to a parent are the other ways
        // for the writer of the files to make a walk long or to stop it.
        itOnPosix("ends for a link to itself and a link to a parent directory", () => {
            const root = createTree({ "a/b.js": "" }, { "a/loop": "..", "a/self": "self", dangling: "nowhere" });
            expect(walkFrom(root, { followSymlinks: false })).toEqual(["a/b.js"]);
            // A directory is entered through links at most once, so the link to the parent adds each file once
            expect(walkFrom(root, { followSymlinks: true })).toEqual(["a/b.js", "a/loop/a/b.js"]);
            expect(walkFrom(root, { followSymlinks: true, patterns: ["a/self", "dangling", "a/*.js"] })).toEqual([
                "a/b.js",
            ]);
        });
    });
});
