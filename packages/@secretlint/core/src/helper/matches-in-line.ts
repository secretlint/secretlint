/**
 * Decide if a regular expression finds the same matches in each line as in the whole content.
 *
 * It is true if no part of the regular expression can match a line feed: then no match goes over a line,
 * and a look at a line feed gives the same answer as a look at the end of the content.
 * It is false for any syntax that is not known, because a wrong "true" makes a pattern miss a match.
 * A wrong "false" only costs time.
 */

/**
 * The escapes that never match a line feed, with one character after "\\".
 * A digit is not one of them: "\12" can be a reference to a group or a line feed
 */
const SAFE_ESCAPES = new Set("dwSbBtrfv");
/**
 * An escape that has a code: "\x41" and "\u0041". The code of a line feed is not safe
 */
const CODE_ESCAPE = /^(?:x([0-9a-fA-F]{2})|u([0-9a-fA-F]{4}))/;
const LINE_FEED = 0x0a;

/**
 * Return the index after the escape at `index`, or -1 if it may match a line feed or is not known
 */
const skipSafeEscape = (source: string, index: number): number => {
    const escaped = source[index + 1];
    if (escaped === undefined) {
        return -1;
    }
    if (SAFE_ESCAPES.has(escaped) || /[^0-9A-Za-z\n]/.test(escaped)) {
        return index + 2;
    }
    const code = CODE_ESCAPE.exec(source.slice(index + 1, index + 6));
    if (code !== null && Number.parseInt((code[1] ?? code[2]) as string, 16) !== LINE_FEED) {
        return index + 1 + code[0].length;
    }
    return -1;
};

/**
 * Return the index after the character class at `index`, or -1 if it may match a line feed or is not known
 */
const skipSafeClass = (source: string, index: number, isUnicode: boolean): number => {
    let end = index + 1;
    while (end < source.length && source[end] !== "]") {
        end += source[end] === "\\" ? 2 : 1;
    }
    if (end >= source.length) {
        return -1;
    }
    const characterClass = source.slice(index, end + 1);
    // The syntax of a class is complex, such as a range from an escape. The regular expression itself tells
    // what it matches: a class of one character has no state
    return new RegExp(characterClass, isUnicode ? "u" : "").test("\n") ? -1 : end + 1;
};

export const matchesInLine = (regex: RegExp): boolean => {
    const { source, flags } = regex;
    // "s": "." matches a line feed. "y": a match starts at the end of the last one. "v": classes have another syntax
    if (/[syv]/.test(flags)) {
        return false;
    }
    let index = 0;
    while (index < source.length) {
        const char = source[index] as string;
        if (char === "\\") {
            index = skipSafeEscape(source, index);
        } else if (char === "[") {
            index = skipSafeClass(source, index, flags.includes("u"));
        } else if ((char === "^" || char === "$") && !flags.includes("m")) {
            // The start and the end of the content, which a line does not tell
            return false;
        } else if (char === "(" && /^\(\?[a-z-]*[a-z][a-z-]*:/.test(source.slice(index, index + 12))) {
            // A group with modifiers, such as "(?s:...)"
            return false;
        } else if (char === "\n") {
            return false;
        } else {
            index++;
        }
        if (index < 0) {
            return false;
        }
    }
    return true;
};
