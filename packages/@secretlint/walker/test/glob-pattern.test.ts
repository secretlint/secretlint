import path from "node:path";
import { describe, it, expect } from "vitest";
import { Minimatch } from "minimatch";
import {
    compileGlobPattern,
    compileGlobStepper,
    GlobPatternError,
    MAX_BRACE_EXPANSIONS,
    MAX_PATTERN_LENGTH,
    STEP_DEAD,
    STEP_UNSUPPORTED,
} from "../src/glob-pattern.js";

/**
 * `path.matchesGlob()` of Node.js matches with the minimatch that Node.js bundles, with these options.
 * minimatch is in devDependencies, in the version that Node.js 22, 24 and 26 bundle,
 * to check the results with the `dot` option, which Node.js does not give.
 */
const minimatchLikeNode = (pattern: string, dot: boolean): ((path: string) => boolean) => {
    const matcher = new Minimatch(pattern, {
        windowsPathsNoEscape: true,
        nonegate: true,
        nocomment: true,
        optimizationLevel: 2,
        platform: "linux",
        nocaseMagicOnly: true,
        dot,
    });
    return (path) => matcher.match(path);
};

/** A random number generator with a seed, so a failure can be reproduced */
const createRandom = (seed: number) => {
    let state = seed;
    return (limit: number): number => {
        state = (state * 1103515245 + 12345) & 0x7fffffff;
        return state % limit;
    };
};

const PATH_PARTS = [
    "a",
    "b",
    "c",
    ".a",
    ".b",
    "ab",
    "a.a",
    "1",
    "2",
    "3",
    "01",
    "/",
    "/",
    "/",
    ".",
    "-",
    "]",
    "[",
    "(",
    ")",
    "|",
    "{",
    "}",
    "@",
    "!",
    "$",
    "aa",
    "ba",
    "é",
];

/**
 * The reference for a pattern. Node.js itself is the reference when `dot` is false.
 * Node.js has no `dot` option, so minimatch is the reference when `dot` is true,
 * and with a Node.js that has no `path.matchesGlob()` (before 22.5.0).
 */
const referenceOf = (pattern: string, dot: boolean): ((path: string) => boolean) => {
    if (!dot && typeof path.posix.matchesGlob === "function") {
        return (target) => path.posix.matchesGlob(target, pattern);
    }
    return minimatchLikeNode(pattern, dot);
};

/**
 * Compare with the reference ({@link referenceOf}) for random patterns made of `tokens`, and random paths,
 * with `dot` false and true. Returns the differences, at most 20.
 */
const compareWithReference = (options: { tokens: string[]; seed: number; patterns: number }): string[] => {
    const random = createRandom(options.seed);
    const differences: string[] = [];
    for (let patternIndex = 0; patternIndex < options.patterns; patternIndex++) {
        let pattern = "";
        const partCount = 1 + random(6);
        for (let index = 0; index < partCount; index++) {
            pattern += options.tokens[random(options.tokens.length)];
        }
        for (const dot of [false, true]) {
            let own: (path: string) => boolean;
            try {
                own = compileGlobPattern(pattern, { dot });
            } catch (error) {
                // A pattern over a limit is not compared
                if (error instanceof GlobPatternError) continue;
                throw error;
            }
            let expected: (path: string) => boolean;
            try {
                expected = referenceOf(pattern, dot);
                // Node.js throws when a path is tested, so test one here
                expected("a");
            } catch {
                // minimatch, and so Node.js, throws a SyntaxError for some patterns,
                // such as a named class followed by `-`: https://github.com/nodejs/node/issues/67322
                continue;
            }
            for (let pathIndex = 0; pathIndex < 12; pathIndex++) {
                let raw = "";
                const length = 1 + random(5);
                for (let index = 0; index < length; index++) raw += PATH_PARTS[random(PATH_PARTS.length)];
                // The walker gives paths without empty, `.`, or `..` segments
                const path = raw
                    .split("/")
                    .filter((segment) => segment !== "" && segment !== "." && segment !== "..")
                    .join("/");
                if (path === "") continue;
                if (own(path) !== expected(path) && differences.length < 20) {
                    differences.push(`${JSON.stringify(pattern)} ${JSON.stringify(path)} dot: ${dot}`);
                }
            }
        }
    }
    return differences;
};

type Cases = Record<string, boolean>;
const check = (pattern: string, cases: Cases, options: { dot?: boolean } = {}): void => {
    const matcher = compileGlobPattern(pattern, options);
    for (const [path, expected] of Object.entries(cases)) {
        expect(matcher(path), `${pattern} against ${path}`).toBe(expected);
    }
};

describe("compileGlobPattern", () => {
    describe("syntax", () => {
        it("`*` matches any characters in a segment", () => {
            check("*.ts", { "a.ts": true, "a.js": false, "src/a.ts": false, ".ts": false });
            check("src/*", { "src/a.ts": true, "src/a/b.ts": false, src: false });
            check("a*b*c", { abc: true, axxbxxc: true, ab: false });
        });

        it("`?` matches one character in a segment", () => {
            check("?.ts", { "a.ts": true, "ab.ts": false, ".ts": false });
            check("a?c", { abc: true, "a/c": false, ac: false });
        });

        it("`**` as a whole segment matches any number of segments", () => {
            check("**/*.ts", { "a.ts": true, "src/a.ts": true, "src/x/y/a.ts": true, "a.js": false });
            check("src/**/a.ts", { "src/a.ts": true, "src/x/y/a.ts": true, "a.ts": false });
            check("**", { a: true, "a/b": true });
        });

        it("`**` at the end needs one segment or more", () => {
            check("src/**", { "src/a.ts": true, "src/x/a.ts": true, src: false });
        });

        it("`**` that is not a whole segment is `*`", () => {
            check("src/**.ts", { "src/a.ts": true, "src/x/a.ts": false });
            check("a**/b", { "ax/b": true, "a/x/b": false });
        });

        it("`[...]` matches one of the characters", () => {
            check("[abc].ts", { "a.ts": true, "d.ts": false });
            check("[a-c]x", { bx: true, dx: false });
            check("[!abc].ts", { "d.ts": true, "a.ts": false });
            check("[^abc].ts", { "d.ts": true, "a.ts": false });
            check("[]a]", { "]": true, a: true, b: false });
            check("[a-]", { a: true, "-": true, b: false });
        });

        it("`[[:name:]]` matches a named class of characters", () => {
            check("[[:alpha:]]", { a: true, é: true, "1": false });
            check("[[:digit:]]x", { "1x": true, ax: false });
            check("[[:upper:][:digit:]]", { A: true, "1": true, a: false });
            check("[![:alpha:]]", { "1": true, a: false });
            check("[[:xdigit:]]", { f: true, g: false });
            check("[[:space:]]", { " ": true, a: false });
        });

        it("`[` without `]` is the character itself, and `[a]` is the character `a`", () => {
            check("[a", { "[a": true, a: false });
            check("a[]b", { "a[]b": true });
            check("[a]b", { ab: true });
        });

        it("a class that can match no character never matches", () => {
            check("[z-a]x", { x: false, zx: false, "[z-a]x": false });
        });

        it("`{a,b}` is expanded to each member", () => {
            check("*.{ts,js}", { "a.ts": true, "a.js": true, "a.css": false });
            check("{src,test}/*.ts", { "src/a.ts": true, "test/a.ts": true, "lib/a.ts": false });
            check("a{b,c{d,e}}f", { abf: true, acdf: true, acef: true, acf: false });
            check("{a/b,c}/d", { "a/b/d": true, "c/d": true, "a/d": false });
            check("a{,b}", { a: true, ab: true });
        });

        it("`{1..3}` and `{a..c}` are expanded to each member of the sequence", () => {
            check("file{1..3}", { file1: true, file3: true, file4: false });
            check("{1..10}", { "5": true, "10": true, "11": false });
            check("{01..10}", { "05": true, "5": false });
            check("{1..9..3}", { "1": true, "4": true, "7": true, "2": false });
            check("{3..1}", { "2": true });
            check("{a..e}", { c: true, f: false });
        });

        it("braces without `,` or a sequence, and braces that are not closed, are the characters themselves", () => {
            check("a{b}c", { "a{b}c": true, abc: false });
            check("a{b,c", { "a{b,c": true, ab: false });
            check("${a,b}", { "${a,b}": true, $a: false });
        });

        it("braces are expanded before anything else is read", () => {
            check("[{a,b}]", { a: true, b: true });
            check("@({a,b})", { a: true, b: true });
            check("{*,**}/a", { "x/a": true, "x/y/a": true });
        });

        it("`@(a|b)` matches one of the alternatives", () => {
            check("*.@(ts|js)", { "a.ts": true, "a.js": true, "a.css": false });
            check("@(src|test)/a", { "src/a": true, "test/a": true, "lib/a": false });
        });

        it("`?(a|b)` matches zero or one of the alternatives", () => {
            check("a?(b|c)d", { ad: true, abd: true, acd: true, abcd: false });
        });

        it("`*(a|b)` matches zero or more of the alternatives", () => {
            check("x*(a|b)", { x: true, xa: true, xabba: true, xc: false });
        });

        it("`+(a|b)` matches one or more of the alternatives", () => {
            check("x+(a|b)", { x: false, xa: true, xabba: true, xc: false });
        });

        it("`!(a|b)` matches anything but the alternatives", () => {
            check("!(a|b)", { c: true, ab: true, a: false, b: false });
            check("!(*.min).js", { "a.js": true, "a.min.js": false });
            check("!(node_modules)/a", { "src/a": true, "node_modules/a": false });
        });

        it("what follows `!(...)` in the segment is a part of what must not match", () => {
            // `!(a)b` does not match `ab`, but it matches `aab`: `a` followed by `b` is not the whole of it
            check("!(a)b", { ab: false, aab: true, cb: true, b: true });
        });

        it("groups can be in groups", () => {
            check("@(a|+(b|c))", { a: true, bcb: true, d: false });
            check("!(@(a|b)c)", { ac: false, bc: false, cc: true });
        });

        it("`(`, `)` and `|` without `@`, `?`, `*`, `+` or `!` before `(` are the characters themselves", () => {
            check("(a|b)", { "(a|b)": true, a: false });
            check("app/(group)/page.tsx", { "app/(group)/page.tsx": true, "app/group/page.tsx": false });
        });

        it("a group that is not closed is the characters themselves", () => {
            check("@(a|b", { "@(a|b": true, a: false });
        });

        it("`\\` is a path separator", () => {
            check("src\\*.ts", { "src/a.ts": true });
            check("\\*", { "*": false });
        });

        it("separators in a row are one separator", () => {
            check("a//b", { "a/b": true });
        });

        it("`name/..` is removed", () => {
            check("a/../b", { b: true, "a/b": false });
        });

        it("a pattern with `./`, `../` or `/` at the start, or `/` at the end, matches no path of the walker", () => {
            check("./a", { a: false });
            check("../a", { a: false });
            check("/a", { a: false });
            check("a/", { a: false });
        });

        it("is case-sensitive", () => {
            check("*.TS", { "a.TS": true, "a.ts": false });
            check("[a-c]", { B: false });
        });

        it("`!` at the start and `#` at the start are the characters themselves", () => {
            // The walker reads `!` at the start of a pattern before the pattern is compiled
            check("!a", { "!a": true, b: false });
            check("#a", { "#a": true });
        });
    });

    describe("dot", () => {
        it("`*`, `?` and `[...]` at the start of a segment do not match `.` when dot is false", () => {
            check("*", { a: true, ".a": false });
            check("?a", { ba: true, ".a": false });
            check("[.a]b", { ab: true, ".b": false });
            check("src/*", { "src/a": true, "src/.env": false });
        });

        it("`**` does not match a segment that starts with `.` when dot is false", () => {
            check("**/a", { "x/a": true, ".x/a": false, "x/.y/a": false });
            check("**", { a: true, ".a": false, "a/.b": false });
            check("src/**", { "src/a": true, "src/.env": false, "src/.x/a": false });
        });

        it("a pattern that names the `.` matches it when dot is false", () => {
            check(".*", { ".a": true, a: false });
            check("**/.env", { ".env": true, "src/.env": true, ".x/.env": false });
            check(".github/**", { ".github/workflows/a.yml": true });
            check("{.,}*", { ".a": true, a: true });
        });

        it("`.` that is not at the start of a segment is matched when dot is false", () => {
            check("a*", { "a.b": true });
            check("*.ts", { "a.b.ts": true });
        });

        it("groups at the start of a segment do not match `.` when dot is false", () => {
            check("@(*|x)", { a: true, ".a": false });
            check("!(a)", { b: true, ".b": false });
            check("+(?)", { ab: true, "a.b": true, ".a": false });
            check("@(.a|b)", { ".a": true, b: true });
        });

        it("`*`, `?`, `[...]`, `**` and groups match `.` at the start of a segment when dot is true", () => {
            check("*", { a: true, ".a": true }, { dot: true });
            check("?a", { ".a": true }, { dot: true });
            check("[.a]b", { ".b": true }, { dot: true });
            check("**/a", { ".x/a": true, "x/.y/a": true }, { dot: true });
            check("**", { ".a": true, "a/.b": true }, { dot: true });
            check("**/*", { ".env": true, ".github/workflows/a.yml": true, "src/.env": true }, { dot: true });
            check("!(a)", { ".b": true }, { dot: true });
        });
    });

    describe("the same results as Node.js", () => {
        const tokensOfBasicSyntax = [
            "a",
            "b",
            "c",
            ".",
            "/",
            "/",
            "*",
            "**",
            "?",
            "[ab]",
            "[!a]",
            "[a-c]",
            "{a,b}",
            "{a,.b}",
            "{1..3}",
            "-",
            "ab",
            "/**/",
            "**/",
            "*.a",
            ".a",
            "a/",
            "{a/b,c}",
            "[.]",
            "[[:alpha:]]",
        ];
        const tokensOfGroups = [
            "@(a|b)",
            "?(a)",
            "*(a|b)",
            "+(a|.b)",
            "!(a)",
            "!(a|b)",
            "@(",
            "|",
            ")",
            "(",
            "+(",
            "!(",
            "*(",
            "?(",
            "@(*|.a)",
            "!(*.a)",
            "!()",
            "+(?)",
            "*([ab])",
        ];
        const tokensOfBrokenSyntax = [
            "[",
            "]",
            "{",
            "}",
            ",",
            "!",
            "^",
            "..",
            "$",
            "{}",
            "{a}",
            "[]",
            "[!]",
            "[a-",
            "[z-a]",
            "\\",
            "#",
            "//",
            "./",
            "../",
            "[[:digit:]]",
            "[^.]",
            "{a..c}",
            "{3..1}",
            "{01..3}",
            "{a,b",
            "a,b}",
        ];

        it("for `*`, `?`, `**`, classes and braces", () => {
            for (const seed of [1, 2, 3]) {
                expect(compareWithReference({ tokens: tokensOfBasicSyntax, seed, patterns: 3000 })).toEqual([]);
            }
        });

        it("for groups such as `@(a|b)` and `!(a)`", () => {
            const tokens = [...tokensOfBasicSyntax, ...tokensOfGroups];
            for (const seed of [1, 2, 3]) {
                expect(compareWithReference({ tokens, seed, patterns: 3000 })).toEqual([]);
            }
        });

        it("for patterns with syntax that is not closed or not valid", () => {
            const tokens = [...tokensOfBasicSyntax, ...tokensOfGroups, ...tokensOfBrokenSyntax];
            for (const seed of [1, 2, 3]) {
                expect(compareWithReference({ tokens, seed, patterns: 3000 })).toEqual([]);
            }
        });

        it("reads a path in parts with the same results, as the walker does", () => {
            const tokens = [...tokensOfBasicSyntax, ...tokensOfGroups, ...tokensOfBrokenSyntax];
            const random = createRandom(4);
            const differences: string[] = [];
            for (let patternIndex = 0; patternIndex < 3000; patternIndex++) {
                let pattern = "";
                const partCount = 1 + random(6);
                for (let index = 0; index < partCount; index++) pattern += tokens[random(tokens.length)];
                for (const dot of [false, true]) {
                    let stepper;
                    let whole: (path: string) => boolean;
                    try {
                        stepper = compileGlobStepper(pattern, { dot });
                        whole = compileGlobPattern(pattern, { dot });
                    } catch (error) {
                        if (error instanceof GlobPatternError) continue;
                        throw error;
                    }
                    if (typeof stepper === "function") continue;
                    for (let pathIndex = 0; pathIndex < 12; pathIndex++) {
                        const segments: string[] = [];
                        const count = 1 + random(4);
                        for (let index = 0; index < count; index++) {
                            let segment = "";
                            const length = 1 + random(3);
                            for (let k = 0; k < length; k++) segment += PATH_PARTS[random(PATH_PARTS.length)];
                            segment = segment.replaceAll("/", "");
                            if (segment !== "" && segment !== "." && segment !== "..") segments.push(segment);
                        }
                        if (segments.length === 0) continue;
                        const target = segments.join("/");
                        // The directories, each followed by `/`, and then the name of the file
                        let state = stepper.start;
                        let actual: boolean | undefined;
                        for (let index = 0; index < segments.length; index++) {
                            state = stepper.advance(state, segments[index] as string);
                            if (state >= 0 && index < segments.length - 1) state = stepper.advance(state, "/");
                            if (state < 0) break;
                        }
                        if (state === STEP_DEAD) actual = false;
                        else if (state !== STEP_UNSUPPORTED) actual = stepper.isMatch(state);
                        actual ??= stepper.test(target);
                        if (actual !== whole(target) && differences.length < 20) {
                            differences.push(`${JSON.stringify(pattern)} ${JSON.stringify(target)} dot: ${dot}`);
                        }
                    }
                }
            }
            expect(differences).toEqual([]);
        });

        // `path.matchesGlob()` is in Node.js 22.5.0 and later
        it.skipIf(typeof path.posix.matchesGlob !== "function")(
            "for `path.matchesGlob()` of the Node.js that runs the tests, when dot is false",
            () => {
                const cases: [pattern: string, path: string][] = [
                    ["*.ts", "a.ts"],
                    ["*.ts", "src/a.ts"],
                    ["**/*.ts", "src/x/a.ts"],
                    ["**/*", ".env"],
                    ["**/*", "src/.env"],
                    ["**/.env", "src/.env"],
                    ["src/**", "src"],
                    ["src/**", "src/a"],
                    ["src/**.ts", "src/x/a.ts"],
                    ["[!a].ts", "b.ts"],
                    ["[[:digit:]].ts", "1.ts"],
                    ["*.{ts,js}", "a.js"],
                    ["{1..10}", "5"],
                    ["a{b}c", "a{b}c"],
                    ["*.@(ts|js)", "a.js"],
                    ["!(*.min).js", "a.min.js"],
                    ["!(*.min).js", "a.js"],
                    ["!(a)b", "aab"],
                    ["(a|b)", "a"],
                    ["src\\*.ts", "src/a.ts"],
                    ["./a", "a"],
                    ["!a", "b"],
                ];
                for (const [pattern, target] of cases) {
                    expect(compileGlobPattern(pattern)(target), `${pattern} against ${target}`).toBe(
                        path.posix.matchesGlob(target, pattern),
                    );
                }
            },
        );
    });

    describe("limits", () => {
        const elapsed = (run: () => void): number => {
            const start = performance.now();
            run();
            return performance.now() - start;
        };

        it("does not take long for patterns that make a backtracking matcher slow", () => {
            const name = `${"a".repeat(5000)}c`;
            const patterns = [
                "*a*a*a*a*a*a*a*a*a*a*b",
                "**/a*a*a*a*a*a*a*a*b",
                "+(+(+(a)))b",
                "*(a|aa)*(a|aa)*(a|aa)b",
                "*(*(a|aa)|*(aa|a))b",
                "{a,a}{a,a}{a,a}{a,a}{a,a}{a,a}{a,a}{a,a}{a,a}{a,a}*b",
                "*[ab][ab][ab][ab][ab][ab][ab][ab][ab][ab][ab][ab]b",
            ];
            const time = elapsed(() => {
                for (const pattern of patterns) {
                    expect(compileGlobPattern(pattern)(name), pattern).toBe(false);
                }
            });
            expect(time).toBeLessThan(2000);
        });

        it("does not take long for `!(...)`, and the time does not grow with the square of the length", () => {
            const patterns = [
                "!(*a*a*a*b)/x",
                "!(*a*a*a)!(*a*a)!(*a)b",
                "+(!(*a*a*a*a|*a*a*b)|a)c",
                "*(!(+(a|aa)b)|a)!(*(a)*(a)b)c",
                "*(!(a))*(!(b))*(!(c))z",
            ];
            const time = elapsed(() => {
                for (const pattern of patterns) {
                    expect(compileGlobPattern(pattern)("a".repeat(20_000)), pattern).toBe(false);
                }
            });
            expect(time).toBeLessThan(2000);
        });

        it("does not take long for a path with many segments", () => {
            const deep = `${"a/".repeat(5000)}c`;
            const time = elapsed(() => {
                expect(compileGlobPattern(`${"**/a/".repeat(50)}b`)(deep)).toBe(false);
                expect(compileGlobPattern("**/!(a)/**/!(a)/b")(deep)).toBe(false);
            });
            expect(time).toBeLessThan(2000);
        });

        it("throws for a pattern that is too long", () => {
            expect(() => compileGlobPattern("a".repeat(MAX_PATTERN_LENGTH))).not.toThrow();
            expect(() => compileGlobPattern("a".repeat(MAX_PATTERN_LENGTH + 1))).toThrow(GlobPatternError);
        });

        it("throws for braces that expand to too many patterns", () => {
            expect(() => compileGlobPattern(`{1..${MAX_BRACE_EXPANSIONS}}`)).not.toThrow();
            expect(() => compileGlobPattern(`{1..${MAX_BRACE_EXPANSIONS + 1}}`)).toThrow(GlobPatternError);
            expect(() => compileGlobPattern("{1..1000000000}")).toThrow(GlobPatternError);
            expect(() => compileGlobPattern("{a,b}".repeat(11))).toThrow(GlobPatternError);
            expect(() => compileGlobPattern("{a,b}".repeat(40))).toThrow(GlobPatternError);
        });

        it("throws for braces and groups that are nested too deeply, without a stack overflow", () => {
            expect(() => compileGlobPattern(`${"{a,".repeat(1300)}a${"}".repeat(1300)}`)).toThrow(GlobPatternError);
            expect(() => compileGlobPattern(`${"+(".repeat(2000)}a${")".repeat(2000)}`)).toThrow(GlobPatternError);
            expect(() => compileGlobPattern(`${"{".repeat(2000)}a${"}".repeat(2000)}`)).not.toThrow();
        });

        it("throws for `!(...)` that would need too many states", () => {
            // Each `!(...)` has a copy of what follows it, so the size doubles with each one in a row
            expect(() => compileGlobPattern("!(a)!(b)!(c)!(d)x")).not.toThrow();
            expect(() => compileGlobPattern("!(a)".repeat(8))).toThrow(GlobPatternError);
            expect(() => compileGlobPattern("!(a)".repeat(30))).toThrow(GlobPatternError);
        });

        it("does not take long to throw", () => {
            const time = elapsed(() => {
                for (const pattern of [
                    "!(a)".repeat(1000),
                    "{a,b}".repeat(800),
                    "{1..9}".repeat(600),
                    "+(".repeat(2000),
                ]) {
                    expect(() => compileGlobPattern(pattern)).toThrow(GlobPatternError);
                }
                // Not closed, so these are the characters themselves
                for (const pattern of ["{a,".repeat(1300), "[".repeat(4000), "(a|".repeat(1000)]) {
                    expect(compileGlobPattern(pattern)("a")).toBe(false);
                }
            });
            expect(time).toBeLessThan(2000);
        });

        it("says which pattern and why in the error", () => {
            expect(() => compileGlobPattern("{1..5000}.ts")).toThrow(
                'Invalid glob pattern "{1..5000}.ts": braces expand to more than 1024 patterns',
            );
        });

        it("has a code for each reason, which does not depend on the message", () => {
            const codeOf = (pattern: string): string => {
                try {
                    compileGlobPattern(pattern);
                } catch (error) {
                    if (error instanceof GlobPatternError) {
                        expect(error.pattern).toBe(pattern);
                        return error.code;
                    }
                    throw error;
                }
                return "";
            };
            expect(codeOf("a".repeat(MAX_PATTERN_LENGTH + 1))).toBe("PATTERN_TOO_LONG");
            expect(codeOf("a\u0000b")).toBe("CONTROL_CHARACTER");
            expect(codeOf("{1..5000}.ts")).toBe("TOO_MANY_BRACE_EXPANSIONS");
            expect(codeOf(`${"{a,".repeat(40)}a${"}".repeat(40)}`)).toBe("BRACES_TOO_DEEP");
            expect(codeOf(`${"+(".repeat(40)}a${")".repeat(40)}`)).toBe("GROUPS_TOO_DEEP");
            expect(codeOf("!(a)".repeat(8))).toBe("TOO_MANY_NEGATIONS");
            expect(codeOf(`!(a)!(a)!(a)!(a)${"x".repeat(3000)}`)).toBe("PATTERN_TOO_COMPLEX");
            expect(codeOf("*.ts")).toBe("");
        });

        it("matches !(...) with the table, and without it when a !(...) is in a !(...)", () => {
            const matcher = compileGlobPattern("**/!(*.min).js", { dot: true });
            expect(matcher("a/b/c.js")).toBe(true);
            expect(matcher("a/b/c.min.js")).toBe(false);
            expect(matcher("a.min/c.js")).toBe(true);
            expect(matcher(".min.js")).toBe(false);
            const nested = compileGlobPattern("!(!(a|b)c)", { dot: true });
            expect(nested("ac")).toBe(true);
            expect(nested("xc")).toBe(false);
            expect(nested("x")).toBe(true);
        });

        it("goes on to match !(...) when the table of the fast matcher is full", () => {
            // Each `*` starts the content of the `!(...)` again, so the sets of active states do not repeat
            const pattern = "*!(*a*b)c";
            const matcher = compileGlobPattern(pattern, { dot: true });
            const expected = minimatchLikeNode(pattern, true);
            const random = createRandom(2);
            for (let count = 0; count < 200; count++) {
                let name = "";
                for (let index = 0; index < 300; index++) name += "abc"[random(3)];
                expect(matcher(name)).toBe(expected(name));
            }
        });

        it("does not take long for a repeated group of many !(...)", () => {
            // A path can pass any subset of the `!(...)`, so the table is not used
            const names = [
                "prod",
                "test",
                "mock",
                "dev",
                "stage",
                "build",
                "vendor",
                "demo",
                "local",
                "tmp",
                "old",
                "sample",
            ];
            const pattern = `**/+(${names.map((name) => `!(${name})`).join("|")}).ts`;
            const time = elapsed(() => {
                const matcher = compileGlobPattern(pattern, { dot: true });
                const expected = minimatchLikeNode(pattern, true);
                for (const target of ["a/b.ts", "src/prod.ts", "prod.ts", "a/prodtest.ts", "a/b.js"]) {
                    expect(matcher(target), target).toBe(expected(target));
                }
            });
            expect(time).toBeLessThan(1000);
        });

        it("goes on to match when the table of the fast matcher is full", () => {
            // Each of the last 14 characters can be `a` or `b`, so there are many sets of active states
            const matcher = compileGlobPattern(`*a${"?".repeat(14)}`);
            const random = createRandom(1);
            for (let count = 0; count < 300; count++) {
                let name = "";
                for (let index = 0; index < 60; index++) name += random(2) === 0 ? "a" : "b";
                expect(matcher(name), name).toBe(name.charAt(name.length - 15) === "a");
            }
        });
    });
});
