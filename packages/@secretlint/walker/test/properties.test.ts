import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import * as fc from "fast-check";
import { afterAll, describe, expect, it } from "vitest";
import { compileGitignore, foldName } from "../src/gitignore.js";
import {
    compileGlobPattern,
    compileGlobStepper,
    expandBraces,
    GlobPatternError,
    MAX_BRACE_EXPANSIONS,
    STEP_DEAD,
    STEP_UNSUPPORTED,
} from "../src/glob-pattern.js";
import { walk, walkIterateSync, walkSync } from "../src/index.js";
import { referenceOf } from "./helpers/glob-reference.js";

/**
 * Properties: what must be true for every input, checked with inputs that fast-check generates.
 * When a property fails, fast-check prints the smallest input that it found and a seed to run it again.
 *
 * The number of inputs for each property is `numRuns` × {@link RUNS}. Set `PROPERTY_RUNS=20` to try 20 times more.
 */
const RUNS = Number(process.env.PROPERTY_RUNS ?? 1);
const runs = (numRuns: number): { numRuns: number } => ({ numRuns: Math.ceil(numRuns * RUNS) });

const compileOrCode = (pattern: string, dot: boolean): ((path: string) => boolean) | string => {
    try {
        return compileGlobPattern(pattern, { dot });
    } catch (error) {
        if (error instanceof GlobPatternError) return error.code;
        throw error;
    }
};

// ---------------------------------------------------------------------------------------------
// Inputs
// ---------------------------------------------------------------------------------------------

/** Parts of a glob pattern without braces. A pattern is some of them in a row. */
const GLOB_TOKENS = [
    "a",
    "b",
    "c",
    "ab",
    ".",
    ".a",
    "/",
    "/",
    "/",
    "*",
    "*",
    "**",
    "**/",
    "/**",
    "?",
    "[ab]",
    "[!a]",
    "[^b]",
    "[a-c]",
    "[[:alpha:]]",
    "[",
    "]",
    "(",
    ")",
    "|",
    "@(a|b)",
    "?(a)",
    "+(a|b)",
    "*(a|ab)",
    "!(a)",
    "!(a|b)",
    "!(",
    "+(",
    "+()",
    "@()",
    "*.js",
    "\\",
    "é",
];
const BRACE_TOKENS = ["{", "}", ",", "{a,b}", "{a,b/c}", "{1..3}", "{a..c}", "{,a}", "{a}", "$", "..", "{/,a}"];

const tokens = (list: readonly string[], maxLength: number): fc.Arbitrary<string> =>
    fc.array(fc.constantFrom(...list), { minLength: 0, maxLength }).map((parts) => parts.join(""));

const plainPattern = tokens(GLOB_TOKENS, 8);
const bracePattern = tokens([...GLOB_TOKENS, ...BRACE_TOKENS], 8);

/** A path as the walker tests it: names separated by `/`, without an empty name, `.` or `..` */
const NAMES = [
    "a",
    "b",
    "c",
    "ab",
    "ba",
    "abc",
    ".a",
    ".b",
    "a.js",
    "b.js",
    ".a.js",
    "é",
    "a[",
    "]",
    "(a)",
    "a|b",
    "!a",
];
const targetPath = fc.array(fc.constantFrom(...NAMES), { minLength: 1, maxLength: 5 }).map((names) => names.join("/"));
const targetPaths = fc.array(targetPath, { minLength: 1, maxLength: 12 });

/** Any text, with the characters that patterns and rules give a meaning more often than the others */
const anyText = fc.oneof(
    fc.string({ unit: "binary", maxLength: 60 }),
    fc.string({ unit: fc.constantFrom(...Array.from("*?[]{}()!|/\\,.-^:@+# \n\r\t\0ab1é")), maxLength: 80 }),
);

// ---------------------------------------------------------------------------------------------
// Glob patterns
// ---------------------------------------------------------------------------------------------

describe("properties of glob patterns", () => {
    it("any text is a pattern or a GlobPatternError, and a pattern tests any text", async () => {
        await fc.assert(
            fc.property(anyText, anyText, fc.boolean(), (pattern, target, dot) => {
                const matcher = compileOrCode(pattern, dot);
                if (typeof matcher === "string") return;
                expect(typeof matcher(target)).toBe("boolean");
            }),
            runs(3000),
        );
    });

    it("a pattern with braces matches what one of the patterns that the braces expand to matches", async () => {
        await fc.assert(
            fc.property(
                plainPattern,
                fc.array(plainPattern, { minLength: 2, maxLength: 4 }),
                plainPattern,
                targetPaths,
                fc.boolean(),
                (before, members, after, targets, dot) => {
                    // `,` and braces are not in the parts, so the braces are these members and nothing else
                    const whole = compileOrCode(`${before}{${members.join(",")}}${after}`, dot);
                    const each = members.map((member) => compileOrCode(`${before}${member}${after}`, dot));
                    if (typeof whole === "string" || each.some((matcher) => typeof matcher === "string")) return;
                    for (const target of targets) {
                        const expected = each.some((matcher) => (matcher as (path: string) => boolean)(target));
                        expect(whole(target), target).toBe(expected);
                    }
                },
            ),
            runs(1500),
        );
    });

    it("the braces of any text expand to a limited number of patterns", async () => {
        await fc.assert(
            fc.property(fc.oneof(bracePattern, anyText), (pattern) => {
                let expanded: string[];
                try {
                    expanded = expandBraces(pattern.replaceAll("\0", "").replaceAll("\u0001", ""));
                } catch (error) {
                    expect(error).toBeInstanceOf(GlobPatternError);
                    return;
                }
                expect(expanded.length).toBeLessThanOrEqual(MAX_BRACE_EXPANSIONS);
                expect(new Set(expanded).size).toBe(expanded.length);
            }),
            runs(3000),
        );
    });

    it("a pattern without special characters matches only itself", async () => {
        const plainName = fc.string({ unit: fc.constantFrom(...Array.from("abc.-_ é1")), minLength: 1, maxLength: 6 });
        const plainPath = fc
            .array(
                plainName.filter((name) => name !== "." && name !== ".."),
                { minLength: 1, maxLength: 4 },
            )
            .map((names) => names.join("/"));
        await fc.assert(
            fc.property(plainPath, plainPath, fc.boolean(), (pattern, other, dot) => {
                const matcher = compileGlobPattern(pattern, { dot });
                expect(matcher(pattern)).toBe(true);
                expect(matcher(other)).toBe(other === pattern);
            }),
            runs(2000),
        );
    });

    it("reading a path in parts gives the result of testing the whole path", async () => {
        await fc.assert(
            fc.property(bracePattern, targetPaths, fc.boolean(), (pattern, targets, dot) => {
                let stepper;
                try {
                    stepper = compileGlobStepper(pattern, { dot });
                } catch (error) {
                    expect(error).toBeInstanceOf(GlobPatternError);
                    return;
                }
                const whole = compileGlobPattern(pattern, { dot });
                for (const target of targets) {
                    const expected = whole(target);
                    expect(stepper.test(target), target).toBe(expected);
                    // As the walker does: the name of each directory with `/`, then the name of the file
                    const names = target.split("/");
                    let state = stepper.start;
                    for (let index = 0; index < names.length && state >= 0; index++) {
                        state = stepper.advance(state, index < names.length - 1 ? `${names[index]}/` : names[index]!);
                    }
                    if (state === STEP_UNSUPPORTED) continue;
                    // A dead state: nothing that starts with what was read matches
                    if (state === STEP_DEAD) expect(expected, target).toBe(false);
                    else expect(stepper.isMatch(state), target).toBe(expected);
                }
            }),
            runs(3000),
        );
    });

    it("`dot: true` matches every path that `dot: false` matches", async () => {
        await fc.assert(
            fc.property(bracePattern, targetPaths, (pattern, targets) => {
                const withoutDot = compileOrCode(pattern, false);
                const withDot = compileOrCode(pattern, true);
                if (typeof withoutDot === "string" || typeof withDot === "string") return;
                for (const target of targets) {
                    if (withoutDot(target)) expect(withDot(target), target).toBe(true);
                }
            }),
            runs(3000),
        );
    });

    it("gives the result of Node.js and minimatch", async () => {
        await fc.assert(
            fc.property(
                tokens([...GLOB_TOKENS, ...BRACE_TOKENS], 6),
                targetPaths,
                fc.boolean(),
                (pattern, targets, dot) => {
                    const matcher = compileOrCode(pattern, dot);
                    // The reference has no such limits
                    if (typeof matcher === "string") return;
                    // minimatch creates a regular expression that is not valid for some patterns, such as `[[:alpha:]],`
                    let expected: boolean[];
                    try {
                        const reference = referenceOf(pattern, dot);
                        expected = targets.map((target) => reference(target));
                    } catch (error) {
                        expect(error).toBeInstanceOf(SyntaxError);
                        return;
                    }
                    expect(targets.map((target) => matcher(target))).toEqual(expected);
                },
            ),
            runs(2000),
        );
    });
});

// ---------------------------------------------------------------------------------------------
// Ignore rules
// ---------------------------------------------------------------------------------------------

const RULE_TOKENS = [
    "a",
    "b",
    "c",
    "ab",
    "A",
    ".",
    ".a",
    "/",
    "/",
    "*",
    "*",
    "**",
    "**/",
    "/**",
    "?",
    "[ab]",
    "[!a]",
    "[a-c]",
    "[[:alpha:]]",
    "[",
    "]",
    "\\",
    "\\*",
    "!",
    "#",
    " ",
    "*.js",
    "é",
];
const rule = fc.oneof(
    { weight: 5, arbitrary: tokens(RULE_TOKENS, 6) },
    { weight: 1, arbitrary: tokens(RULE_TOKENS, 6).map((text) => `!${text}`) },
    { weight: 1, arbitrary: tokens(RULE_TOKENS, 6).map((text) => `/${text}`) },
    { weight: 1, arbitrary: tokens(RULE_TOKENS, 6).map((text) => `${text}/`) },
);
const rules = fc.array(rule, { minLength: 0, maxLength: 8 });
const RULE_NAMES = ["a", "b", "c", "ab", "A", "B", ".a", "a.js", "b.js", "A.JS", "é", "a b", "#a", "!a", "a*"];
const rulePath = fc.array(fc.constantFrom(...RULE_NAMES), { minLength: 1, maxLength: 5 });

describe("properties of ignore rules", () => {
    it("any text is a list of rules, which tests any path", async () => {
        await fc.assert(
            fc.property(fc.array(anyText, { maxLength: 4 }), anyText, fc.boolean(), (contents, target, ignoreCase) => {
                const result = compileGitignore(contents, { ignoreCase }).test(target);
                expect(typeof result.ignored).toBe("boolean");
                expect(result.ignored && result.unignored).toBe(false);
            }),
            runs(3000),
        );
    });

    it("testing an entry of a directory gives the result of testing its path", async () => {
        await fc.assert(
            fc.property(rules, rulePath, fc.boolean(), fc.boolean(), (lines, names, isDirectory, ignoreCase) => {
                const matcher = compileGitignore([lines.join("\n")], { ignoreCase });
                const name = names.at(-1) as string;
                const directories = names.slice(0, -1);
                const relDir = directories.map((directory) => `${directory}/`).join("");
                const expected = matcher.test(`${relDir}${name}${isDirectory ? "/" : ""}`);
                // The rules of the directory, picked from its whole path
                const direct = matcher.forDirectory(foldName(relDir, ignoreCase));
                expect(matcher.testEntry(direct, foldName(name, ignoreCase), isDirectory)).toEqual(expected);
                // And picked name by name, as the walker does when it goes down
                let stepped = matcher.forDirectory("");
                for (const directory of directories) {
                    stepped = matcher.forSubdirectory(stepped, foldName(directory, ignoreCase));
                }
                expect(matcher.testEntry(stepped, foldName(name, ignoreCase), isDirectory)).toEqual(expected);
            }),
            runs(5000),
        );
    });

    it("comments, empty lines and the way lines end do not change a result", async () => {
        await fc.assert(
            fc.property(rules, fc.array(rulePath, { minLength: 1, maxLength: 8 }), (lines, paths) => {
                // A rule that ends with `\` would take the line break as its last character
                fc.pre(lines.every((line) => !line.endsWith("\\")));
                const plain = compileGitignore([lines.join("\n")]);
                const noisy = compileGitignore([lines.flatMap((line) => ["# comment", "", line]).join("\r\n")]);
                for (const names of paths) {
                    const target = names.join("/");
                    expect(noisy.test(target), target).toEqual(plain.test(target));
                }
            }),
            runs(2000),
        );
    });

    it("with ignoreCase, A-Z and a-z give the same result", async () => {
        await fc.assert(
            fc.property(rules, fc.array(rulePath, { minLength: 1, maxLength: 8 }), (lines, paths) => {
                const matcher = compileGitignore([lines.join("\n")], { ignoreCase: true });
                for (const names of paths) {
                    const target = names.join("/");
                    const upper = target.replace(/[a-z]+/g, (text) => text.toUpperCase());
                    expect(matcher.test(upper), target).toEqual(matcher.test(target));
                }
            }),
            runs(2000),
        );
    });

    it("a rule after all others decides for what it matches", async () => {
        await fc.assert(
            fc.property(rules, fc.array(rulePath, { minLength: 1, maxLength: 8 }), (lines, paths) => {
                fc.pre(lines.every((line) => !line.endsWith("\\")));
                const ignoresAll = compileGitignore([[...lines, "*"].join("\n")]);
                const includesAll = compileGitignore([[...lines, "*", "!*"].join("\n")]);
                for (const names of paths) {
                    const target = names.join("/");
                    expect(ignoresAll.test(target), target).toEqual({ ignored: true, unignored: false });
                    expect(includesAll.test(target), target).toEqual({ ignored: false, unignored: true });
                }
            }),
            runs(1000),
        );
    });
});

// ---------------------------------------------------------------------------------------------
// Walk
// ---------------------------------------------------------------------------------------------

/** Names of a tree. None has a glob character, so a pattern with one is never the path of a file. */
const TREE_NAMES = ["a", "b", "c", "ab", ".a", "a.js", "b.js", ".b.js", "é"];
const treeFile = fc
    .array(fc.constantFrom(...TREE_NAMES), { minLength: 1, maxLength: 4 })
    .map((names) => names.join("/"));
const tree = fc.uniqueArray(treeFile, { minLength: 1, maxLength: 14 });

/** A glob pattern for a walk: segments separated by `/`, at least one of them with a glob character */
const WALK_SEGMENTS = [
    "a",
    "b",
    "ab",
    ".a",
    "*",
    "*",
    "**",
    "**",
    "?",
    "*.js",
    "a*",
    "[ab]",
    "[!a]",
    "{a,b}",
    "{a,.a}",
    "!(a)",
    "@(a|b)*",
    ".*",
];
const WALK_DYNAMIC = /[*?[{(]/;
const walkPattern = fc
    .array(fc.constantFrom(...WALK_SEGMENTS), { minLength: 1, maxLength: 4 })
    .map((segments) => segments.join("/"))
    // A pattern that starts with `!` is an exclusion for the walker, also `!(a)/b`
    .filter((pattern) => WALK_DYNAMIC.test(pattern) && !pattern.startsWith("!"));

// A walk creates a tree of files for each input, which is slow on some file systems
describe("properties of a walk", { timeout: 120_000 }, () => {
    // All trees are in one directory, which is removed at the end. A tree is removed when its property was checked.
    const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "walker-property-")));
    let treeCount = 0;
    afterAll(() => fs.rmSync(base, { recursive: true, force: true }));
    const removeTree = (root: string): void => fs.rmSync(root, { recursive: true, force: true });
    /** Create the files that can be created: a name can not be a file and a directory */
    const createTree = (files: readonly string[]): { root: string; files: string[] } => {
        const root = path.join(base, String(treeCount++));
        fs.mkdirSync(root);
        const created: string[] = [];
        for (const file of files) {
            try {
                fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
                fs.writeFileSync(path.join(root, file), "", { flag: "wx" });
                created.push(file);
            } catch {
                // A part of the path is a file, or the path is a directory
            }
        }
        return { root, files: created.sort() };
    };
    const relativeTo = (root: string, files: readonly string[]): string[] => {
        const from = root.replaceAll("\\", "/");
        return files.map((file) => path.posix.relative(from, file)).sort();
    };

    it("selects the files that a pattern matches and no exclusion matches", async () => {
        await fc.assert(
            fc.asyncProperty(
                tree,
                fc.array(walkPattern, { minLength: 1, maxLength: 3 }),
                fc.array(walkPattern, { minLength: 0, maxLength: 2 }),
                fc.boolean(),
                async (names, patterns, exclusions, dot) => {
                    const { root, files } = createTree(names);
                    const included = patterns.map((pattern) => compileGlobPattern(pattern, { dot }));
                    const excluded = exclusions.map((pattern) => compileGlobPattern(pattern, { dot }));
                    const expected = files.filter(
                        (file) => included.some((test) => test(file)) && !excluded.some((test) => test(file)),
                    );
                    const options = {
                        cwd: root,
                        dot,
                        patterns: [...patterns, ...exclusions.map((pattern) => `!${pattern}`)],
                    };
                    const found = walkSync(options);
                    expect(relativeTo(root, found)).toEqual(expected);
                    // No file twice, and the three functions give the same files
                    expect(new Set(found).size).toBe(found.length);
                    expect([...walkIterateSync(options)].sort()).toEqual([...found].sort());
                    expect((await walk(options)).sort()).toEqual([...found].sort());
                    removeTree(root);
                },
            ),
            runs(150),
        );
    });

    it("leaves out the files that the ignore rules ignore, and what is below an ignored directory", async () => {
        await fc.assert(
            fc.property(
                tree,
                fc.array(rules, { minLength: 1, maxLength: 2 }),
                fc.boolean(),
                (names, ruleSets, ignoreCase) => {
                    const { root, files } = createTree(names);
                    const matchers = ruleSets.map((lines) => compileGitignore([lines.join("\n")], { ignoreCase }));
                    const isIgnored = (file: string): boolean => {
                        const parts = file.split("/");
                        return matchers.some((matcher) => {
                            // A directory that is ignored is not read, so nothing below it can be included again
                            for (let count = 1; count < parts.length; count++) {
                                if (matcher.test(`${parts.slice(0, count).join("/")}/`).ignored) return true;
                            }
                            return matcher.test(file).ignored;
                        });
                    };
                    const found = walkSync({ cwd: root, dot: true, ignoreRules: ruleSets, ignoreCase });
                    expect(relativeTo(root, found)).toEqual(files.filter((file) => !isIgnored(file)));
                    removeTree(root);
                },
            ),
            runs(150),
        );
    });

    it("a pattern more never selects fewer files, and an exclusion or a set of rules more never selects more", async () => {
        await fc.assert(
            fc.property(
                tree,
                fc.array(walkPattern, { minLength: 1, maxLength: 2 }),
                walkPattern,
                rules,
                fc.boolean(),
                (names, patterns, extra, lines, dot) => {
                    const { root } = createTree(names);
                    const selected = new Set(walkSync({ cwd: root, dot, patterns }));
                    const withPattern = new Set(walkSync({ cwd: root, dot, patterns: [...patterns, extra] }));
                    const withExclusion = walkSync({ cwd: root, dot, patterns: [...patterns, `!${extra}`] });
                    const withRules = walkSync({ cwd: root, dot, patterns, ignoreRules: [lines] });
                    for (const file of selected) expect(withPattern.has(file), file).toBe(true);
                    for (const file of withExclusion) expect(selected.has(file), file).toBe(true);
                    for (const file of withRules) expect(selected.has(file), file).toBe(true);
                    removeTree(root);
                },
            ),
            runs(100),
        );
    });
});
