import { createRegExp } from "@textlint/regexp-string-matcher";

// `/source/flags`, the same form as @textlint/regexp-string-matcher reads as a regular expression
const REGEXP_STRING_PATTERN = /^\/.+\/[dgimsuy]*$/;

/**
 * Create a function that checks if a value is allowed by the items of an option.
 * - `/source/flags` is a regular expression, and allows a value that it matches
 * - Any other string allows only the same value. It does not match a part of the value, unlike `allows`
 *
 * An invalid option throws an error, because ignoring it could hide a key.
 */
export const createAllowMatcher = (optionName: string, items: unknown): ((value: string) => boolean) => {
    const createError = (reason: string, cause?: unknown) =>
        new Error(`@secretlint/secretlint-rule-gcp: the option "${optionName}" ${reason}`, { cause });
    if (items === undefined) {
        return () => false;
    }
    if (!Array.isArray(items)) {
        throw createError("should be an array of strings");
    }
    const strings = new Set<string>();
    const regExps: RegExp[] = [];
    for (const item of items as unknown[]) {
        if (typeof item !== "string" || item.length === 0) {
            throw createError("should be an array of non-empty strings");
        }
        if (!REGEXP_STRING_PATTERN.test(item)) {
            strings.add(item);
            continue;
        }
        try {
            regExps.push(createRegExp(item));
        } catch (error) {
            throw createError(`has an invalid regular expression: ${item}`, error);
        }
    }
    // `search()` does not depend on `lastIndex` of the regular expression, which has the `g` flag
    return (value) => strings.has(value) || regExps.some((regExp) => value.search(regExp) !== -1);
};
