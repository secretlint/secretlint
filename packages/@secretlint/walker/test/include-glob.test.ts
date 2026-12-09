import { describe, it, expect } from "vitest";
import picomatch from "picomatch";
import { compileIncludeGlob } from "../src/include-glob.js";

/**
 * The walker matched include patterns with picomatch (`{ dot: true }`) before.
 * picomatch is kept in devDependencies only to check that the results are the same.
 */
const picomatchResult = (pattern: string, path: string): boolean => picomatch(pattern, { dot: true })(path);

/** A random number generator with a seed, so a failure can be reproduced */
const createRandom = (seed: number) => {
    let state = seed;
    return (limit: number): number => {
        state = (state * 1103515245 + 12345) & 0x7fffffff;
        return state % limit;
    };
};

/**
 * Compare with picomatch for random patterns made of `tokens`, and random paths.
 * Returns the differences, at most 20.
 */
const compareWithPicomatch = (options: { tokens: string[]; seed: number; patterns: number }): string[] => {
    const random = createRandom(options.seed);
    const pathParts = ["a", "b", ".", "/", "x", "1", "2", "ab", "a/b", "é"];
    const differences: string[] = [];
    for (let patternIndex = 0; patternIndex < options.patterns; patternIndex++) {
        let pattern = "";
        const partCount = 1 + random(5);
        for (let index = 0; index < partCount; index++) {
            pattern += options.tokens[random(options.tokens.length)];
        }
        const own = compileIncludeGlob(pattern);
        const expected = picomatch(pattern, { dot: true });
        for (let pathIndex = 0; pathIndex < 40; pathIndex++) {
            let path = "";
            const length = 1 + random(6);
            for (let index = 0; index < length; index++) path += pathParts[random(pathParts.length)];
            // The walker gives paths without empty, `.`, or `..` segments
            path = path.replace(/\/+/g, "/").replace(/^\/|\/$/g, "");
            if (path === "" || path.split("/").some((segment) => segment === "." || segment === "..")) continue;
            if (own(path) !== expected(path) && differences.length < 20) {
                differences.push(`${JSON.stringify(pattern)} ${JSON.stringify(path)}: picomatch ${expected(path)}`);
            }
        }
    }
    return differences;
};

const check = (pattern: string, paths: Record<string, boolean>) => {
    const matcher = compileIncludeGlob(pattern);
    const actual = Object.fromEntries(Object.keys(paths).map((path) => [path, matcher(path)]));
    expect(actual, pattern).toEqual(paths);
};

describe("compileIncludeGlob", () => {
    it("matches `*`, `?`, and `**`", () => {
        check("*.ts", { "a.ts": true, ".a.ts": true, "src/a.ts": false, "a.js": false });
        check("?.ts", { "a.ts": true, "ab.ts": false, "é.ts": true });
        check("**/*.ts", { "a.ts": true, "src/a.ts": true, "src/.hidden/a.ts": true, "a.js": false });
        check("src/**", { src: true, "src/a": true, "src/a/b": true, srcx: false });
        check("a/**/b", { "a/b": true, "a/x/y/b": true, "a/xb": false });
        check("a**", { ab: true, "ab/c": false });
        check("**", { a: true, "a/b/c": true });
    });

    it("matches character classes", () => {
        check("[a-c].ts", { "a.ts": true, "c.ts": true, "d.ts": false });
        check("[^a].ts", { "b.ts": true, "a.ts": false });
        check("[!a].ts", { "b.ts": true, "a.ts": false });
        check("[[:digit:]].ts", { "1.ts": true, "a.ts": false });
        check("x[^a]y", { "x/y": false, xby: true });
        check("[]]", { "]": true });
        // A class without a range or other special characters also matches its text, as in picomatch
        check("**/[param]/*.ts", { "[param]/b.ts": true, "p/b.ts": true, "[param]x/b.ts": false });
        check("[a-c]/*", { "b/x": true, "[a-c]/x": false });
        check("**/[😀]/*.ts", { "[😀]/a.ts": true });
        // A class that is not closed matches itself
        check("[a", { "[a": true, a: false });
    });

    it("expands braces", () => {
        check("**/*.{js,ts}", { "a.js": true, "src/a.ts": true, "a.jsx": false });
        check("{src,test}/**/*.ts", { "src/a.ts": true, "test/x/a.ts": true, "lib/a.ts": false });
        check("{a,b{c,d}}.ts", { "a.ts": true, "bc.ts": true, "bd.ts": true, "b.ts": false });
        check("{,a}.ts", { ".ts": true, "a.ts": true });
        check("{a/b,c}.ts", { "a/b.ts": true, "c.ts": true });
        check("{**/a,b}", { "x/y/a": true, b: true, a: false });
        // A brace without `,` or a range, and a brace that is not closed, match themselves
        check("{a}.ts", { "{a}.ts": true, "a.ts": false });
        check("a{b", { "a{b": true, ab: false });
    });

    it("expands ranges in braces like Bash", () => {
        check("{1..3}.ts", { "1.ts": true, "3.ts": true, "4.ts": false });
        check("{a..c}.ts", { "b.ts": true, "d.ts": false });
        check("{1..10}.ts", { "1.ts": true, "10.ts": true, "0.ts": false });
        check("{01..03}.ts", { "02.ts": true, "2.ts": false });
        check("{1..10..3}.ts", { "4.ts": true, "5.ts": false });
    });

    it("matches extglobs", () => {
        check("*.@(js|ts)", { "a.js": true, "a.ts": true, "a.md": false });
        check("a?(b).ts", { "a.ts": true, "ab.ts": true, "abb.ts": false });
        check("a*(b).ts", { "a.ts": true, "abbb.ts": true });
        check("a+(b).ts", { "a.ts": false, "ab.ts": true });
        check("!(a).ts", { "b.ts": true, "a.ts": false, "ab.ts": true });
    });

    it("treats `(`, `)`, and `|` without an extglob character as themselves", () => {
        // A route group of Next.js. picomatch reads `(group)` as a group of a regular expression and also matches `group/a.ts`.
        check("app/(group)/*.ts", { "app/(group)/a.ts": true, "app/group/a.ts": false });
        check("a|b", { "a|b": true, a: false });
        // `)` of `(group)` does not close the extglob
        check("**/@((group)|test)/*.ts", { "(group)/a.ts": true, "test/a.ts": true, "group/a.ts": false });
        // `)` in braces does not close a `(` before them
        check("**/report ({draft),final)}.ts", { "report (draft).ts": true, "report (final).ts": true });
        // A `{` that is not closed does not hide the `)` of an extglob
        check("**/@(draft{|src)/*.ts", { "src/a.ts": true, "draft{/a.ts": true, "draft/a.ts": false });
    });

    it("gives the same results as picomatch for `*`, `?`, `**`, classes, and braces", () => {
        const tokens = [
            "a",
            "b",
            ".",
            "/",
            "1",
            "é",
            "*",
            "**",
            "?",
            "**/",
            "/**",
            "[ab]",
            "[^a]",
            "[a-c]",
            "[[:alpha:]]",
            "{a,b}",
            "{a,}",
            "{,a}",
            "{x,{a,b}}",
            "{a/b,c}",
            "{1..3}",
            "{**,a}",
            "{a/**,b}",
            "{**/a,b}",
            "{a/**/b,c}",
        ];
        for (const seed of [1, 2, 3]) {
            expect(compareWithPicomatch({ tokens, seed, patterns: 2000 })).toEqual([]);
        }
    });

    it("gives the same results as picomatch for extglobs that are not followed by `?`", () => {
        // picomatch reads `?` after an extglob as a lazy quantifier of a regular expression: `@(a|b)?` matches `a`.
        // `*(` is left out, because `*` before it makes `**(`, and `**` just before or after an extglob is left out:
        // picomatch reads them in its own way, which depends on the kind of the extglob.
        const tokens = ["a", "b", "/", "*", "[ab]", "{a,b}", "**/", "/**", "@(a|b)", "+(a|b)", "+(a)", "@(a/b|c)"];
        for (const seed of [1, 2]) {
            expect(compareWithPicomatch({ tokens, seed, patterns: 2000 })).toEqual([]);
        }
    });

    it("differs from picomatch only in the documented cases", () => {
        // `[!a]` is a negated class, as in Bash and Git. picomatch matches `!` or `a`
        expect(compileIncludeGlob("[!a].ts")("b.ts")).toBe(true);
        expect(picomatchResult("[!a].ts", "b.ts")).toBe(false);
        // A range of more than one character is expanded. picomatch makes `[1-10]` of it
        expect(compileIncludeGlob("{1..10}.ts")("5.ts")).toBe(true);
        expect(picomatchResult("{1..10}.ts", "5.ts")).toBe(false);
        // `!(a)` matches any name except `a`, as in Bash. picomatch tests only the start of it in the middle of a pattern
        expect(compileIncludeGlob("!(a)/x")("ab/x")).toBe(true);
        expect(picomatchResult("!(a)/x", "ab/x")).toBe(false);
        // `(` without an extglob character
        expect(compileIncludeGlob("(a|b).ts")("a.ts")).toBe(false);
        expect(picomatchResult("(a|b).ts", "a.ts")).toBe(true);
    });

    it("does not take long for patterns that make a backtracking matcher slow", () => {
        const name = `${"a".repeat(5000)}c`;
        const patterns = [
            "*a*a*a*a*a*a*a*a*a*a*b",
            "**/a*a*a*a*a*a*a*a*b",
            "+(+(+(a)))b",
            "*(a|aa)*(a|aa)*(a|aa)b",
            "!(*a*a*a*b)/x",
            "{a,a}{a,a}{a,a}{a,a}{a,a}{a,a}{a,a}{a,a}{a,a}{a,a}{a,a}{a,a}*b",
        ];
        const start = performance.now();
        for (const pattern of patterns) {
            expect(compileIncludeGlob(pattern)(name), pattern).toBe(false);
        }
        expect(performance.now() - start).toBeLessThan(2000);
    });

    it("treats a range with too many members as itself", () => {
        check("{1..100000}", { "5": false, "{1..100000}": true });
    });
});
