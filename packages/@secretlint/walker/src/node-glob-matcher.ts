import path from "node:path";

/**
 * Match include patterns with `path.matchesGlob()` of Node.js (stable since v22.20.0 and v24.8.0).
 *
 * `path.matchesGlob()` has no option like `{ dot: true }` of picomatch: `*`, `?`, and `**` do not match
 * a name that starts with `.`, so `**\/*` would not match `.env`, and `src/**\/*.ts` would not enter `src/.hidden/`.
 * Secretlint has to find `.env`, so the leading `.` of each name is replaced with a character that no path has,
 * in the path and in the pattern, before the match.
 */
const DOT = "";

/** Replace `.` at the start of each segment with {@link DOT}. `.` and `..` segments are kept. */
const maskDots = (value: string): string => {
    let result = "";
    let segmentStart = true;
    for (let index = 0; index < value.length; index++) {
        const character = value[index] as string;
        if (segmentStart && character === "." && !isDotSegment(value, index)) {
            result += DOT;
        } else {
            result += character;
        }
        segmentStart = character === "/";
    }
    return result;
};

const isDotSegment = (value: string, index: number): boolean => {
    const end = value.indexOf("/", index);
    const segment = value.slice(index, end === -1 ? undefined : end);
    return segment === "." || segment === "..";
};

/**
 * Compile an include pattern into a matcher for a relative path with `/` as the separator.
 */
export const compileNodeGlob = (pattern: string): ((relativePath: string) => boolean) => {
    const maskedPattern = maskDots(pattern);
    return (relativePath) => path.posix.matchesGlob(maskDots(relativePath), maskedPattern);
};
