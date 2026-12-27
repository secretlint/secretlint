/**
 * The keyword scan: the first step of a lint.
 *
 * A lint has two steps:
 * 1. Scan the bytes of a source for the keywords of the rules.
 * 2. Run the rules that the keywords select.
 *
 * `lintSource()` does both steps. This module is the first step alone, so that a caller can run it somewhere else,
 * such as in a worker thread, and pass the result to `lintSource()`.
 * It also checks the lines that have a keyword with the regular expressions of the patterns,
 * so it tells if a rule runs for the source.
 * It does not import rules or config, and it does not depend on Node.js.
 */
import { createKeywordMatcher, getKeywordMatcher, type KeywordMatcherTables } from "./helper/keyword-matcher.js";
import { formatGuardedKeyword, type KeywordGuard } from "./helper/keyword-guard.js";
import { groupPatternsByKeyword, hasLineMatchInBytes, isKeywordFound } from "./helper/line-check.js";
import { lazy } from "./helper/lazy.js";

/**
 * What the keyword scan looks for. It is plain data, so it can be sent to a worker thread.
 * `getKeywordScanPlan()` of `@secretlint/core` creates it from a config.
 */
export type KeywordScanPlan = {
    /**
     * It identifies the keywords and the patterns of the plan.
     * `lintSource()` uses a result only if it has the id of its own plan.
     */
    readonly id: string;
    readonly keywords: readonly string[];
    /**
     * `guards[i]` is the guard of `keywords[i]`: the characters of a set, and the least count of them
     * after the keyword. It is undefined if the keyword has no guard.
     * A keyword can be in `keywords` more than once, with different guards.
     */
    readonly guards: readonly (KeywordGuard | undefined)[];
    /**
     * true if no rule runs for a source that has none of the keywords.
     * Then the result of the lint of such a source has no messages, and the caller does not need to lint it.
     * It is false if a rule or a pattern without keywords is enabled.
     */
    readonly requiresKeyword: boolean;
    /**
     * What decides if a rule runs for a source that has a keyword
     */
    readonly ruleCheck: KeywordScanRuleCheck;
};
/**
 * The data of the rules that the scan needs to tell if a rule runs for a source that has a keyword.
 * It has the regular expressions of the patterns as strings, not the rules.
 */
export type KeywordScanRuleCheck = {
    /**
     * Indexes of the keywords that select a rule or a pattern for the whole content
     */
    readonly contentKeywordIndexes: readonly number[];
    /**
     * The patterns that run on the lines that have their keywords
     */
    readonly linePatterns: readonly {
        readonly source: string;
        readonly flags: string;
        readonly keywordIndexes: readonly number[];
        /**
         * The id of the pattern in the profile
         */
        readonly profileId: string;
    }[];
};
/**
 * The tables that the scan reads. They depend only on the plan, and they are large if the plan has many keywords.
 * A worker thread that gets them does not create its own. Their content is internal.
 */
export type KeywordScanTables = KeywordMatcherTables;
/**
 * The result of the keyword scan of a source
 */
export type KeywordScanResult = {
    /**
     * `id` of the plan that the scan used
     */
    readonly planId: string;
    /**
     * `found[i] === 1` if `keywords[i]` of the plan is in the bytes.
     * The result does not have the positions of the keywords: a position has an id that only the matcher
     * of the scan knows, so another thread can not read it.
     */
    readonly found: Readonly<Uint8Array>;
    /**
     * true if a keyword of the plan is in the bytes
     */
    readonly hasKeyword: boolean;
    /**
     * true if a pattern matches a line that has its keyword
     */
    readonly lineMatched: boolean;
    /**
     * false if no rule that has keywords runs for the source:
     * the source has no keyword, or it has only keywords of patterns that do not match the lines of the keywords.
     * A rule or a pattern without keywords still runs. See `requiresKeyword` of the plan.
     */
    readonly runsRules: boolean;
};

export const createKeywordScanPlan = ({
    keywords,
    guards,
    requiresKeyword,
    ruleCheck,
}: {
    keywords: readonly string[];
    guards: readonly (KeywordGuard | undefined)[];
    requiresKeyword: boolean;
    ruleCheck: KeywordScanRuleCheck;
}): KeywordScanPlan => {
    // `null` for a keyword without a guard, so that the plan is the same after JSON
    const planGuards = keywords.map((_, index): KeywordGuard | undefined => {
        const guard = guards[index];
        return guard ? { chars: guard.chars, min: guard.min } : undefined;
    });
    // The keywords and the regular expressions may contain any character, so the id is the JSON of them
    return {
        id: JSON.stringify([keywords, planGuards, ruleCheck]),
        keywords: [...keywords],
        guards: planGuards,
        requiresKeyword,
        ruleCheck,
    };
};

export const hasUtf8BOM = (bytes: Uint8Array): boolean => {
    return bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf;
};

export type KeywordScanner = {
    /**
     * Scan UTF-8 bytes for the keywords of the plan, and check the lines that have a keyword of a pattern.
     * The byte order mark is not scanned.
     *
     * If `scansInParts` is true, the bytes can be a part of a source, so that the caller does not need
     * the whole source in memory. Each part ends after a line feed or at the end of the source.
     * No rule runs for the source if `runsRules` is false for all parts.
     * Pass where the part starts in the source as `offset`: only the bytes at the offset 0, which is the default,
     * can start with a byte order mark.
     */
    scan(bytes: Uint8Array, options?: { offset?: number }): KeywordScanResult;
    /**
     * true if the scan of the parts of a source finds the same keywords as the scan of the whole source.
     * It is false if a keyword, or the characters of a guard, can include a line feed.
     */
    readonly scansInParts: boolean;
    /**
     * The tests of lines that the scanner did for each pattern, if it was created with `profile: true`.
     * The duration is in milliseconds.
     */
    lineTests(): KeywordScanLineTests[];
    /**
     * The places of each keyword with a guard since the last call, if the scanner was created with `profile: true`.
     */
    takeGuardCounts(): KeywordScanGuardCount[];
};
export type KeywordScanLineTests = { profileId: string; count: number; duration: number };
/**
 * The places of a keyword with a guard: where the keyword was found, and where its guard was met.
 * `id` is the keyword and its guard, such as `00 [0-9A-Za-z_-]{40,}`.
 */
export type KeywordScanGuardCount = { id: string; found: number; met: number };

// A plan that was sent as JSON has `null` for a keyword without a guard
const guardsOfPlan = (plan: KeywordScanPlan): (KeywordGuard | undefined)[] => {
    return plan.keywords.map((_, index) => plan.guards?.[index] ?? undefined);
};
/**
 * Return the tables for the scanners of other threads. Send them to a thread together with the plan.
 */
export const getKeywordScanTables = (plan: KeywordScanPlan): KeywordScanTables => {
    return getKeywordMatcher(plan.keywords, guardsOfPlan(plan)).getTables();
};

export const createKeywordScanner = (
    plan: KeywordScanPlan,
    options: {
        profile?: boolean;
        /**
         * The result of `getKeywordScanTables()` for the same plan. The scanner creates its own if it is undefined
         */
        tables?: KeywordScanTables;
    } = {},
): KeywordScanner => {
    const guards = guardsOfPlan(plan);
    // The matcher counts the places of the guarded keywords only for the profile
    const matcher =
        options.profile || options.tables
            ? createKeywordMatcher(plan.keywords, guards, {
                  countGuards: options.profile ?? false,
                  tables: options.tables,
              })
            : getKeywordMatcher(plan.keywords, guards);
    const ruleCheck = plan.ruleCheck;
    const linePatterns = ruleCheck.linePatterns.map((pattern) => {
        return {
            // Created at the first use, because most patterns are never tested
            getTester: lazy(() => new RegExp(pattern.source, pattern.flags)),
            keywordIndexes: pattern.keywordIndexes,
            tests: { profileId: pattern.profileId, count: 0, duration: 0 },
        };
    });
    type ScannerLinePattern = (typeof linePatterns)[number];
    // Measure each test only for the profile, because it reads the clock twice for a line
    const test = options.profile
        ? (pattern: ScannerLinePattern, line: string): boolean => {
              const startTime = performance.now();
              const matched = pattern.getTester().test(line);
              pattern.tests.count++;
              pattern.tests.duration += performance.now() - startTime;
              return matched;
          }
        : undefined;
    const view = {
        matcher,
        linePatternsOfKeyword: groupPatternsByKeyword(plan.keywords.length, linePatterns),
    };
    return {
        scansInParts:
            !plan.keywords.some((keyword) => keyword.includes("\n")) &&
            !guards.some((guard) => guard?.chars.includes("\n")),
        scan(bytes, { offset = 0 } = {}) {
            const contentStart = offset === 0 && hasUtf8BOM(bytes) ? 3 : 0;
            const hits = matcher.scan(bytes, contentStart);
            const hasKeyword = hits.count > 0;
            // The lines are always checked here, with the matcher that created the hits
            const lineMatched = hasKeyword && hasLineMatchInBytes(view, hits, bytes, contentStart, test);
            const runsRules =
                hasKeyword && (lineMatched || isKeywordFound(ruleCheck.contentKeywordIndexes, hits.found));
            return { planId: plan.id, found: hits.found, hasKeyword, lineMatched, runsRules };
        },
        takeGuardCounts() {
            return matcher.takeGuardCounts().map(({ keywordIndex, found, met }) => {
                const id = formatGuardedKeyword(
                    plan.keywords[keywordIndex] as string,
                    guards[keywordIndex] as KeywordGuard,
                );
                return { id, found, met };
            });
        },
        lineTests() {
            return linePatterns.filter((pattern) => pattern.tests.count > 0).map((pattern) => ({ ...pattern.tests }));
        },
    };
};
