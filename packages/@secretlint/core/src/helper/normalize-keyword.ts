/**
 * A keyword has the same characters in the UTF-8 bytes of a content and in the decoded string.
 *
 * - The case is ignored only for ASCII letters. Any other character is compared as it is written:
 *   the keyword "K" (U+212A, Kelvin sign) is not found in "k", and "é" is not found in "É".
 * - A lone surrogate has no UTF-8 bytes, and U+FFFD of a decoded string can stand for bytes that are not UTF-8.
 *   With them, the bytes and the string can have different keywords, so they are not in a keyword.
 */
const UNSUPPORTED_CHARACTER = /[\p{Surrogate}\ufffd]/u;

/**
 * Lower-case only the ASCII letters.
 * `String#toLowerCase` changes "K" (U+212A) to "k", and it can change the length of the text, such as for "İ" (U+0130).
 */
export const toAsciiLowerCase = (text: string): string => {
    return text.replace(/[A-Z]+/g, (letters) => letters.toLowerCase());
};

const textEncoder = new TextEncoder();
/**
 * The number of the UTF-8 bytes of the keyword. A character that is not ASCII is two to four of them,
 * and it narrows down the files more than one ASCII character does.
 */
export const keywordLength = (keyword: string): number => textEncoder.encode(keyword).length;

/**
 * Normalize a keyword for matching.
 * Return `undefined` if the keyword matcher can not match it.
 */
export const normalizeKeyword = (keyword: unknown): string | undefined => {
    if (typeof keyword !== "string" || keyword.length === 0 || UNSUPPORTED_CHARACTER.test(keyword)) {
        return undefined;
    }
    return toAsciiLowerCase(keyword);
};
