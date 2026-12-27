/**
 * A lint plan is the rules of a config, compiled for linting many sources.
 *
 * `lintSource()` is called for each file with the same config.
 * The plan keeps what does not depend on the file: the registered rules, their keywords, and their patterns.
 * So linting a file starts with one scan for the keywords of all rules,
 * and a rule does its work only for the files (or the lines) that have its keywords.
 */
import type {
    SecretLintCoreConfig,
    SecretLintCoreConfigRule,
    SecretLintCoreConfigRulePreset,
    SecretLintCoreConfigUnionRule,
    SecretLintRuleCreator,
    SecretLintRuleCreatorOptions,
    SecretLintRuleLocaleTag,
    SecretLintRulePattern,
    SecretLintRulePresetContext,
    SecretLintRawSource,
} from "@secretlint/types";
import { secretLintProfiler } from "@secretlint/profiler";
import debug0 from "debug";
import { getKeywordMatcher, type KeywordMatcher } from "./helper/keyword-matcher.js";
import { keywordLength, normalizeKeyword, toAsciiLowerCase } from "./helper/normalize-keyword.js";
import {
    type KeywordGuard,
    keywordGuardKey,
    KeywordWithoutGuard,
    messageOfShortKeyword,
    MIN_KEYWORD_LENGTH,
    parseKeywordObject,
} from "./helper/keyword-guard.js";
import { createKeywordScanPlan, type KeywordScanPlan } from "./keyword-scan.js";
import type { AllowMessage } from "./messages/filter-message-id.js";
import { creator as rulePattern, type Options as RulePatternOptions } from "./builtin/rules/pattern/index.js";
import { compileUserPatterns } from "./builtin/rules/pattern/user-patterns.js";
import { lazy } from "./helper/lazy.js";
import { groupPatternsByKeyword } from "./helper/line-check.js";

const debug = debug0("@secretlint/core");

type ContentType = SecretLintRawSource["contentType"];

/**
 * A pattern of a rule, compiled for a content type
 */
export type PlanPattern = {
    /**
     * The id of the pattern for the profiler: `{rule id}#{index of the pattern in the rule} {pattern}`
     */
    readonly profileId: string;
    /**
     * The index of the pattern in `keywordPatterns` of the view. -1 if the pattern has no keywords.
     */
    readonly index: number;
    /**
     * Return a copy of the pattern with the "g" flag, for `String#matchAll`. `matchAll` does not change it.
     * The copy is created at the first call, because most patterns never run.
     */
    readonly getRegex: () => RegExp;
    /**
     * Return a copy of the pattern without the "g" and "y" flags, for `RegExp#test`. `test` does not change it.
     * The copy is created at the first call.
     */
    readonly getTester: () => RegExp;
    /**
     * The pattern as the rule declares it
     */
    readonly source: RegExp;
    readonly scope: "line" | "file";
    /**
     * Indexes of the keywords in the matcher. undefined if the pattern runs for all content.
     */
    readonly keywordIndexes: readonly number[] | undefined;
    readonly report: SecretLintRulePattern["report"];
    /**
     * true if `report` is not called for a dummy value.
     * The value is the group `secret` of the match, or the whole match without the group.
     */
    readonly ignoresDummyValue: boolean;
    /**
     * Return false if the pattern does not run for the file path. undefined if it runs for any path.
     */
    readonly filePathFilter: ((filePath: string | undefined) => boolean) | undefined;
    /**
     * true if the pattern reports the file by its path, without matching the content.
     * It has no keywords, and it runs when `filePathFilter` returns true.
     */
    readonly pathOnly: boolean;
};
/**
 * A registered rule
 */
export type PlanRule = {
    descriptorRule: SecretLintCoreConfigRule;
    /**
     * The id of the preset, if the rule is registered by a preset
     */
    ruleParentId: string | undefined;
    /**
     * Normalized `meta.keywords`. undefined if the rule always runs.
     * It is used only if the rule has no patterns.
     */
    keywords: string[] | undefined;
    /**
     * Declarative patterns. If it is defined, `create()` of the rule is not called.
     */
    patterns: CompiledPattern[] | undefined;
    /**
     * `meta.keywords` and `patterns` of the rule when the plan is created
     */
    metaKeywords: unknown;
    metaPatterns: unknown;
};
/**
 * A keyword of a pattern: the lower-cased keyword, and its guard if the pattern declares a guarded keyword
 */
export type PlanKeyword = {
    readonly keyword: string;
    readonly guard: KeywordGuard | undefined;
    /**
     * `after` of the guarded keyword, as the pattern declares it
     */
    readonly after: string | undefined;
};
type CompiledPattern = {
    source: SecretLintRulePattern;
    getRegex: () => RegExp;
    getTester: () => RegExp;
    scope: "line" | "file";
    keywords: PlanKeyword[] | undefined;
    /**
     * The name of the pattern for the profiler. undefined to use the regular expression.
     */
    name: string | undefined;
    filePathFilter: ((filePath: string | undefined) => boolean) | undefined;
    pathOnly: boolean;
};
/**
 * A rule in a view
 */
export type ViewRule = {
    readonly rule: PlanRule;
    /**
     * Indexes of `meta.keywords` in the matcher, for a rule without patterns.
     * undefined if the rule always runs.
     */
    readonly keywordIndexes: readonly number[] | undefined;
    readonly patterns: readonly PlanPattern[] | undefined;
};
/**
 * The rule ids of the npm scope of Secretlint. A custom rule of another author can not have it.
 */
const PROVIDED_RULE_ID_PREFIX = "@secretlint/secretlint-rule-";
/**
 * Return true if the rule ignores a dummy value, such as a long run of one character or a sequence.
 * It is for the built-in rules that declare patterns: they report the value that the pattern matched.
 * A rule with `create()` can report another thing, such as the whole file for its name.
 * A pattern that a user writes and a custom rule report what they match.
 */
const ignoresDummyValue = (rule: SecretLintRuleCreator<any>): boolean => {
    return rule !== rulePattern && rule.patterns !== undefined && rule.meta.id.startsWith(PROVIDED_RULE_ID_PREFIX);
};
/**
 * The rules that support a content type, and the matcher for their keywords
 */
export type PlanView = {
    readonly rules: readonly ViewRule[];
    /**
     * undefined if no rule has keywords
     */
    readonly matcher: KeywordMatcher | undefined;
    /**
     * The keywords of `matcher` as data. undefined if no rule has keywords
     */
    readonly keywordScanPlan: KeywordScanPlan | undefined;
    /**
     * Patterns with keywords, in the order of the rules
     */
    readonly keywordPatterns: readonly PlanPattern[];
    /**
     * "line" scope patterns for each keyword index
     */
    readonly linePatternsOfKeyword: readonly (readonly PlanPattern[])[];
    /**
     * true if a pattern has no keywords and runs for all content
     */
    readonly hasAlwaysPattern: boolean;
    /**
     * true if a rule without patterns has no keywords and runs for all content
     */
    readonly hasAlwaysRule: boolean;
    /**
     * true if a pattern with keywords needs the whole content ("file" scope)
     */
    readonly hasFilePattern: boolean;
    /**
     * Patterns that report a file by its path. A file runs them when its path matches, even without keywords.
     */
    readonly pathPatterns: readonly PlanPattern[];
};
export type LintPlan = {
    config: SecretLintCoreConfig;
    locale: SecretLintRuleLocaleTag;
    rules: PlanRule[];
    allowMessageIds: AllowMessage[];
    views: Map<ContentType, PlanView>;
    /**
     * What the plan is made from. If it is changed, the plan is created again.
     */
    snapshot: unknown[];
};

const isRulePreset = (
    ruleDescriptor: SecretLintCoreConfigUnionRule,
): ruleDescriptor is SecretLintCoreConfigRulePreset => {
    return ruleDescriptor.rule.meta.type === "preset";
};
const isRule = (ruleDescriptor: SecretLintCoreConfigUnionRule): ruleDescriptor is SecretLintCoreConfigRule => {
    return ruleDescriptor.rule.meta.type === "scanner";
};

/**
 * Normalize keywords.
 * Return undefined if the pre-filter can not be used: no keywords, empty keywords, or an invalid or too short keyword.
 */
const normalizeKeywords = (keywords: unknown): string[] | undefined => {
    if (!Array.isArray(keywords) || keywords.length === 0) {
        return undefined;
    }
    const normalized: string[] = [];
    for (const keyword of keywords) {
        const normalizedKeyword = normalizeKeyword(keyword);
        if (normalizedKeyword === undefined || keywordLength(normalizedKeyword) < MIN_KEYWORD_LENGTH) {
            return undefined;
        }
        normalized.push(normalizedKeyword);
    }
    return normalized;
};
/**
 * Normalize `keywords` of a pattern. An item is a string, or a keyword object `{ keyword, after }`.
 * Return undefined if the pre-filter can not be used: no keywords, empty keywords, or an invalid string.
 * It throws if a string is too short, or if a keyword object is not supported: running the pattern without
 * the keyword or the guard would hide the mistake as a slow lint, and a guard of a newer secretlint must not be read
 * in another way.
 */
const normalizePatternKeywords = (ruleId: string, keywords: unknown): PlanKeyword[] | undefined => {
    if (!Array.isArray(keywords) || keywords.length === 0) {
        return undefined;
    }
    const normalized: (PlanKeyword | undefined)[] = keywords.map((item: unknown) => {
        if (item instanceof KeywordWithoutGuard) {
            return { keyword: toAsciiLowerCase(item.keyword), guard: undefined, after: undefined };
        }
        if (typeof item === "object" && item !== null) {
            try {
                const guarded = parseKeywordObject(item);
                return { keyword: toAsciiLowerCase(guarded.keyword), guard: guarded.guard, after: guarded.after };
            } catch (error) {
                // The message has the reason, because a CLI shows only the message. `cause` is the error of the parser
                throw new Error(
                    `The rule "${ruleId}" has a pattern with a keyword that is not supported.
${error instanceof Error ? error.message : String(error)}`,
                    { cause: error },
                );
            }
        }
        const keyword = normalizeKeyword(item);
        const shortMessage = keyword === undefined ? undefined : messageOfShortKeyword(keyword);
        if (shortMessage !== undefined) {
            throw new Error(
                `The rule "${ruleId}" has a pattern with a keyword that is not supported.\n${shortMessage}`,
            );
        }
        return keyword === undefined ? undefined : { keyword, guard: undefined, after: undefined };
    });
    if (normalized.includes(undefined)) {
        return undefined;
    }
    return normalized as PlanKeyword[];
};

/**
 * Return a copy of the regular expression with the "g" flag.
 * The copy does not share `lastIndex` with the regular expression of the rule.
 */
export const toGlobalRegExp = (pattern: RegExp): RegExp => {
    return new RegExp(pattern.source, pattern.flags.includes("g") ? pattern.flags : `${pattern.flags}g`);
};
const toStatelessFlags = (flags: string): string => {
    return flags.replace(/[gy]/g, "");
};
/**
 * Return a copy of the regular expression without the "g" and "y" flags.
 * `test()` of the copy does not read or write `lastIndex`, so it has no state.
 */
export const toStatelessRegExp = (pattern: RegExp): RegExp => {
    return new RegExp(pattern.source, toStatelessFlags(pattern.flags));
};

/**
 * The properties of a pattern that this version of secretlint knows.
 */
const KNOWN_PATTERN_PROPERTIES: ReadonlySet<string> = new Set([
    "pattern",
    "keywords",
    "scope",
    "when",
    "report",
] satisfies (keyof SecretLintRulePattern<any>)[]);
/**
 * Throw if the pattern has a property that this version of secretlint does not know.
 * A rule is data, and a newer rule may use a property that changes what the pattern matches.
 * Ignoring the property would change the result silently, so it is an error.
 * A new property must have a new name: the meaning of a known property is never changed.
 */
const assertKnownPatternProperties = (rule: SecretLintRuleCreator<any>, pattern: { scope?: unknown }): void => {
    const unknownProperties = Object.keys(pattern).filter((property) => !KNOWN_PATTERN_PROPERTIES.has(property));
    if (unknownProperties.length > 0) {
        throw new Error(
            `The rule "${rule.meta.id}" has a pattern with unknown properties: ${unknownProperties.join(", ")}
This version of secretlint does not support the properties. Please update secretlint.`,
        );
    }
    // A wrong scope is a mistake of the rule, or a scope of a newer secretlint
    const scope = pattern.scope;
    if (scope !== undefined && scope !== "line" && scope !== "file") {
        throw new Error(
            `The rule "${rule.meta.id}" has a pattern with unknown scope: ${JSON.stringify(scope)}
The scope should be "line" or "file". If it is a scope of a newer secretlint, please update secretlint.`,
        );
    }
};
/**
 * `when` of a pattern refers to a boolean option of the rule as `options.<name>`, with or without "!" before it.
 * Other strings are an error, so that a `when` of a newer secretlint, such as an expression with another operator
 * or a value other than the options, never runs on this secretlint with a different result.
 */
const WHEN_PATTERN = /^(!?)options\.([A-Za-z_$][A-Za-z0-9_$]*)$/;
/**
 * Return true if the pattern is enabled for the options of the rule.
 * - `when: "options.name"`: enabled only if the option is true
 * - `when: "!options.name"`: enabled unless the option is true
 * An option that is not set is false.
 */
const isEnabledPattern = (
    rule: SecretLintRuleCreator<any>,
    pattern: SecretLintRulePattern<any>,
    options: SecretLintRuleCreatorOptions,
): boolean => {
    const when: unknown = pattern.when;
    if (when === undefined) {
        return true;
    }
    const matched = typeof when === "string" ? WHEN_PATTERN.exec(when) : null;
    if (!matched) {
        throw new Error(
            `The rule "${rule.meta.id}" has a pattern whose \`when\` is not supported: ${JSON.stringify(when) ?? typeof when}
\`when\` should be "options.<name>" or "!options.<name>", where <name> is a boolean option of the rule.
If it is a \`when\` of a newer secretlint, please update secretlint.`,
        );
    }
    const isNegated = matched[1] === "!";
    const optionName = matched[2];
    // A property that the options object inherits, such as "constructor", is not an option
    const value: unknown = Object.hasOwn(options, optionName)
        ? (options as Record<string, unknown>)[optionName]
        : undefined;
    if (value !== undefined && typeof value !== "boolean") {
        throw new Error(
            `The option "${optionName}" of the rule "${rule.meta.id}" should be a boolean, but it is ${value === null ? "null" : typeof value}.`,
        );
    }
    const optionValue = value === true;
    return isNegated ? !optionValue : optionValue;
};
const compilePattern = (ruleId: string, pattern: SecretLintRulePattern<any>): CompiledPattern => {
    const keywords = normalizePatternKeywords(ruleId, pattern.keywords);
    // A line is found by its keyword, so "line" needs keywords.
    // A keyword with a line break does not tell which line the pattern should run on.
    const canUseLineScope =
        pattern.scope === "line" &&
        keywords !== undefined &&
        keywords.every((keyword) => !keyword.keyword.includes("\n"));
    return {
        source: pattern,
        getRegex: lazy(() => toGlobalRegExp(pattern.pattern)),
        getTester: lazy(() => toStatelessRegExp(pattern.pattern)),
        scope: canUseLineScope ? "line" : "file",
        keywords,
        name: undefined,
        filePathFilter: undefined,
        pathOnly: false,
    };
};
/**
 * Compile the patterns of the rule that are enabled for the options.
 * A disabled pattern is not in the plan, so its keywords are not searched and it never runs.
 */
const compilePatterns = (
    rule: SecretLintRuleCreator<any>,
    options: SecretLintRuleCreatorOptions,
): CompiledPattern[] | undefined => {
    if (rule === rulePattern) {
        // The patterns of `@secretlint/secretlint-rule-pattern` are its options
        return compileUserPatterns(options as RulePatternOptions).map((userPattern) => {
            return {
                ...compilePattern(rule.meta.id, userPattern.pattern),
                name: userPattern.name,
                filePathFilter: userPattern.filePathFilter,
                pathOnly: userPattern.pathOnly,
            };
        });
    }
    const patterns = rule.patterns;
    if (!Array.isArray(patterns)) {
        return undefined;
    }
    patterns.forEach((pattern) => assertKnownPatternProperties(rule, pattern));
    return patterns
        .filter((pattern) => isEnabledPattern(rule, pattern, options))
        .map((pattern) => compilePattern(rule.meta.id, pattern));
};

/**
 * Values of the config that the plan depends on.
 * A config is a plain object, and it can be changed between `lintSource()` calls.
 */
const createConfigSnapshot = (config: SecretLintCoreConfig): unknown[] => {
    const snapshot: unknown[] = [config.sharedOptions, config.rules, config.rules.length];
    for (const descriptor of config.rules) {
        snapshot.push(descriptor, descriptor.id, descriptor.rule, descriptor.options, descriptor.disabled);
        if (isRulePreset(descriptor)) {
            const presetRules = descriptor.rules;
            snapshot.push(presetRules);
            if (Array.isArray(presetRules)) {
                snapshot.push(presetRules.length);
                for (const presetRule of presetRules) {
                    snapshot.push(
                        presetRule,
                        presetRule.id,
                        presetRule.options,
                        presetRule.disabled,
                        presetRule.severity,
                        presetRule.allowMessageIds,
                    );
                }
            }
        } else {
            const rule = descriptor as SecretLintCoreConfigRule;
            snapshot.push(rule.severity, rule.allowMessageIds);
        }
    }
    return snapshot;
};
/**
 * Return true if nothing that the plan depends on is changed.
 * This runs for each `lintSource()` call, so it compares references only:
 * the config, the rule descriptors, `meta.keywords` and `patterns` of the rules.
 * Replace these arrays and objects to change them. A change inside them is not found.
 */
const isFreshPlan = (plan: LintPlan, config: SecretLintCoreConfig): boolean => {
    const rules = plan.rules;
    for (let i = 0; i < rules.length; i++) {
        const planRule = rules[i] as PlanRule;
        const creator = planRule.descriptorRule.rule;
        if (creator.meta.keywords !== planRule.metaKeywords || creator.patterns !== planRule.metaPatterns) {
            return false;
        }
    }
    const snapshot = plan.snapshot;
    const current = createConfigSnapshot(config);
    if (snapshot.length !== current.length) {
        return false;
    }
    for (let i = 0; i < snapshot.length; i++) {
        if (snapshot[i] !== current[i]) {
            return false;
        }
    }
    return true;
};

const createLintPlan = (config: SecretLintCoreConfig, locale: SecretLintRuleLocaleTag): LintPlan => {
    const registered = new Set<string>();
    const rules: PlanRule[] = [];
    // sharedOptions is {} by default
    // sharedOptions is shared between presets and rules
    const sharedOptions = config.sharedOptions ?? {};
    const registerRule = (descriptorRule: SecretLintCoreConfigRule, ruleParentId: string | undefined) => {
        if (registered.has(descriptorRule.id)) {
            // TODO: more trivial implementation
            throw new Error(`rule.id:${descriptorRule.id} is already registered.

Duplicated rule.id is something wrong in .secretlintrc.
`);
        }
        registered.add(descriptorRule.id);
        rules.push({
            descriptorRule,
            ruleParentId,
            keywords: normalizeKeywords(descriptorRule.rule.meta.keywords),
            // If option is not defined Options is {} by default
            patterns: compilePatterns(descriptorRule.rule, descriptorRule.options || {}),
            metaKeywords: descriptorRule.rule.meta.keywords,
            metaPatterns: descriptorRule.rule.patterns,
        });
    };
    secretLintProfiler.mark({
        type: "@core>setup-rules::start",
    });
    for (const descriptor of config.rules) {
        const ruleId = descriptor.id;
        // Do not register disabled rule
        if (descriptor.disabled) {
            debug("Skip registerRule %s, because it is disabled", ruleId);
            continue;
        }
        debug("registerRule %s", ruleId);
        secretLintProfiler.mark({
            type: "@core>setup-rule::start",
            id: descriptor.rule.meta.id,
        });
        if (isRulePreset(descriptor)) {
            const presetRules = descriptor.rules || [];
            if (!Array.isArray(presetRules)) {
                console.error(`${descriptor.id}:PresetRules is invalid format`, presetRules);
                throw new Error("preset's rules should be an array of rule definitions");
            }
            const context: SecretLintRulePresetContext = {
                sharedOptions,
                registerRule<Options extends SecretLintRuleCreatorOptions>(
                    rule: SecretLintRuleCreator<Options>,
                    defaultValue?: Omit<SecretLintCoreConfigRule<Options>, "id" | "rule">,
                ): void {
                    const descriptorRule = presetRules.find((descriptorRule) => {
                        return descriptorRule.id === rule.meta.id;
                    });
                    // Do not register a rule that is disabled in the preset's rules
                    if (descriptorRule?.disabled) {
                        debug("Skip registerRule %s in %s, because it is disabled", rule.meta.id, descriptor.id);
                        return;
                    }
                    registerRule(
                        {
                            // options and disabled ...
                            ...defaultValue,
                            // Prefer to use user setting
                            // User can override preset setting
                            ...descriptorRule,
                            id: rule.meta.id,
                            // Use undefined instead of {}
                            options: descriptorRule ? descriptorRule.options : undefined,
                            rule: rule as SecretLintRuleCreator<any>,
                            disabled: descriptorRule ? descriptorRule.disabled : undefined,
                            allowMessageIds: descriptorRule ? descriptorRule.allowMessageIds : undefined,
                            severity: descriptorRule ? descriptorRule.severity : undefined,
                        },
                        // parent rule id is rule preset id
                        descriptor.id,
                    );
                },
            };
            // Internally, RulePreset#create calls `registerRule`
            descriptor.rule.create(context, descriptor.options || []);
        } else if (isRule(descriptor)) {
            registerRule(descriptor, undefined);
        } else {
            throw new Error(`Unknown descriptor type: ${String(descriptor)}`);
        }
        secretLintProfiler.mark({
            type: "@core>setup-rule::end",
            id: descriptor.rule.meta.id,
        });
    }
    secretLintProfiler.mark({
        type: "@core>setup-rules::end",
    });
    const allowMessageIds: AllowMessage[] = [];
    for (const { descriptorRule } of rules) {
        const ruleId = descriptorRule.rule.meta.id;
        descriptorRule.allowMessageIds?.forEach((messageId) => {
            allowMessageIds.push({ messageId, ruleId });
        });
    }
    return {
        config,
        locale,
        rules,
        allowMessageIds,
        views: new Map(),
        snapshot: createConfigSnapshot(config),
    };
};

const supportContentType = (rule: PlanRule, contentType: ContentType): boolean => {
    if (contentType === "unknown") {
        return true;
    }
    // "all" is not in the type now, but older rules declare it. It means both text and binary.
    const supportedContentTypes: readonly string[] = rule.descriptorRule.rule.meta.supportedContentTypes;
    return supportedContentTypes.includes("all") || supportedContentTypes.includes(contentType);
};

const createView = (plan: LintPlan, contentType: ContentType): PlanView => {
    const targets = plan.rules.filter((rule) => supportContentType(rule, contentType));
    // `meta.keywords` is for text content. A rule that supports other content always runs for it,
    // because such a rule checks the structure of the content or the file name, not the keywords.
    const keywordsOfRule = (rule: PlanRule): string[] | undefined => {
        return contentType === "text" ? rule.keywords : undefined;
    };
    // A keyword is identified by its text and its guard: the same keyword with another guard is another entry
    const keywordKey = (keyword: PlanKeyword) => JSON.stringify([keyword.keyword, keywordGuardKey(keyword.guard)]);
    const withoutGuard = (keywords: string[] | undefined): PlanKeyword[] | undefined => {
        return keywords?.map((keyword) => ({ keyword, guard: undefined, after: undefined }));
    };
    const allKeywords = new Map<string, PlanKeyword>();
    const addKeywords = (keywords: PlanKeyword[] | undefined) => {
        keywords?.forEach((keyword) => {
            allKeywords.set(keywordKey(keyword), keyword);
        });
    };
    for (const rule of targets) {
        if (rule.patterns) {
            rule.patterns.forEach((pattern) => addKeywords(pattern.keywords));
        } else {
            addKeywords(withoutGuard(keywordsOfRule(rule)));
        }
    }
    const sortedKeys = [...allKeywords.keys()].sort();
    const matcherKeywords = sortedKeys.map((key) => (allKeywords.get(key) as PlanKeyword).keyword);
    const matcherGuards = sortedKeys.map((key) => (allKeywords.get(key) as PlanKeyword).guard);
    const matcher = sortedKeys.length > 0 ? getKeywordMatcher(matcherKeywords, matcherGuards) : undefined;
    const indexOf = new Map(sortedKeys.map((key, index) => [key, index]));
    const toIndexes = (keywords: PlanKeyword[] | undefined): number[] | undefined => {
        return keywords?.map((keyword) => indexOf.get(keywordKey(keyword)) as number);
    };
    // Number the patterns with keywords in the order of the rules
    const patternIndexes = new Map(
        targets
            .flatMap((rule) => rule.patterns ?? [])
            .filter((pattern) => pattern.keywords !== undefined)
            .map((pattern, index) => [pattern, index]),
    );
    const rules = targets.map((rule): ViewRule => {
        if (!rule.patterns) {
            return { rule, keywordIndexes: toIndexes(withoutGuard(keywordsOfRule(rule))), patterns: undefined };
        }
        const patterns = rule.patterns.map((pattern, patternNumber): PlanPattern => {
            // A user-defined pattern is shown by its name, and the profile tells that it has no keywords
            const patternLabel =
                pattern.name === undefined
                    ? String(pattern.source.pattern)
                    : `${pattern.name}${pattern.keywords === undefined && !pattern.pathOnly ? " (no keywords)" : ""}`;
            return {
                // the id of the rule itself: the id of the config can be a short id such as "@secretlint/aws"
                profileId: `${rule.descriptorRule.rule.meta.id}#${patternNumber} ${patternLabel}`,
                index: patternIndexes.get(pattern) ?? -1,
                source: pattern.source.pattern,
                getRegex: pattern.getRegex,
                getTester: pattern.getTester,
                scope: pattern.scope,
                keywordIndexes: toIndexes(pattern.keywords),
                report: pattern.source.report,
                ignoresDummyValue: ignoresDummyValue(rule.descriptorRule.rule),
                filePathFilter: pattern.filePathFilter,
                pathOnly: pattern.pathOnly,
            };
        });
        return { rule, keywordIndexes: undefined, patterns };
    });
    // A path pattern does not read the content, so it is not one of the patterns that the content decides
    const allPatterns = rules.flatMap((rule) => rule.patterns ?? []).filter((pattern) => !pattern.pathOnly);
    const keywordPatterns = allPatterns.filter((pattern) => pattern.keywordIndexes !== undefined);
    const linePatternsOfKeyword = groupPatternsByKeyword(
        matcherKeywords.length,
        keywordPatterns.filter((pattern) => pattern.scope === "line"),
    );
    const hasAlwaysPattern = allPatterns.some((pattern) => pattern.keywordIndexes === undefined);
    const hasAlwaysRule = rules.some((rule) => rule.patterns === undefined && rule.keywordIndexes === undefined);
    const pathPatterns = rules.flatMap((rule) => rule.patterns ?? []).filter((pattern) => pattern.pathOnly);
    return {
        rules,
        matcher,
        // The scanner of the plan uses the same matcher: the matcher is cached by its keywords and guards
        keywordScanPlan:
            matcher !== undefined
                ? createKeywordScanPlan({
                      keywords: matcherKeywords,
                      guards: matcherGuards,
                      // A path pattern runs by the file path, which the scan does not check
                      requiresKeyword: !hasAlwaysPattern && !hasAlwaysRule && pathPatterns.length === 0,
                      alwaysRunsRules: hasAlwaysRule || pathPatterns.length > 0,
                      ruleCheck: {
                          contentKeywordIndexes: rules.flatMap((rule) =>
                              rule.patterns === undefined ? (rule.keywordIndexes ?? []) : [],
                          ),
                          contentPatterns: allPatterns
                              .filter((pattern) => pattern.keywordIndexes === undefined || pattern.scope === "file")
                              .map((pattern) => ({
                                  source: pattern.source.source,
                                  flags: toStatelessFlags(pattern.source.flags),
                                  keywordIndexes: pattern.keywordIndexes,
                                  profileId: pattern.profileId,
                              })),
                          linePatterns: keywordPatterns
                              .filter((pattern) => pattern.scope === "line")
                              .map((pattern) => ({
                                  source: pattern.source.source,
                                  flags: toStatelessFlags(pattern.source.flags),
                                  keywordIndexes: pattern.keywordIndexes as readonly number[],
                                  profileId: pattern.profileId,
                              })),
                      },
                  })
                : undefined,
        keywordPatterns,
        linePatternsOfKeyword,
        hasAlwaysPattern,
        hasAlwaysRule,
        hasFilePattern: keywordPatterns.some((pattern) => pattern.scope === "file"),
        pathPatterns,
    };
};

export const getPlanView = (plan: LintPlan, contentType: ContentType): PlanView => {
    const cached = plan.views.get(contentType);
    if (cached) {
        return cached;
    }
    const view = createView(plan, contentType);
    plan.views.set(contentType, view);
    return view;
};

const planCache = new WeakMap<SecretLintCoreConfig, Map<SecretLintRuleLocaleTag, LintPlan>>();
/**
 * Return the plan for the config.
 * The plan is cached by the config object, and it is created again if the config or a rule is changed.
 */
export const getLintPlan = (config: SecretLintCoreConfig, locale: SecretLintRuleLocaleTag): LintPlan => {
    const plans = planCache.get(config);
    const cached = plans?.get(locale);
    if (cached && isFreshPlan(cached, config)) {
        return cached;
    }
    const plan = createLintPlan(config, locale);
    if (plans) {
        plans.set(locale, plan);
    } else {
        planCache.set(config, new Map([[locale, plan]]));
    }
    return plan;
};
