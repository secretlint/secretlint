import { simplifyGlobPattern } from "./glob-pattern.js";

// `*`, `?`, `[`, `]`, `{`, `}`, and the start of `@(...)`, `+(...)` and `!(...)`
const DYNAMIC_RE = /[*?[\]{}]|[@+!]\(/;

export const isDynamicPattern = (pattern: string): boolean => {
    return DYNAMIC_RE.test(pattern);
};

/**
 * Split a glob pattern into a static walk root and the remaining match pattern.
 *
 * Examples:
 *   "src/**\/*.ini" → { rootDir: "src", matchPattern: "**\/*.ini" }
 *   "**\/*.ini"     → { rootDir: "",    matchPattern: "**\/*.ini" }
 *   "src/foo.ts"    → { rootDir: "src", matchPattern: "foo.ts" }
 *   "/*.md"         → { rootDir: "/",   matchPattern: "*.md" }
 *   "C:/*.md"       → { rootDir: "C:/", matchPattern: "*.md" }
 *
 * The walker uses `rootDir` as the directory to descend into and `matchPattern`
 * as the relative-path pattern to match files against.
 */
export const splitGlobRoot = (pattern: string): { rootDir: string; matchPattern: string } => {
    const segments = pattern.split("/");
    const staticSegments: string[] = [];
    for (const segment of segments) {
        if (isDynamicPattern(segment)) break;
        staticSegments.push(segment);
    }
    if (staticSegments.length === segments.length) {
        // Fully static path: treat last segment as match pattern, the rest as rootDir.
        return {
            rootDir: toRootDir(staticSegments.slice(0, -1)),
            matchPattern: staticSegments[staticSegments.length - 1] ?? "",
        };
    }
    return {
        rootDir: toRootDir(staticSegments),
        matchPattern: segments.slice(staticSegments.length).join("/"),
    };
};

/**
 * Join the static segments. The root of the file system keeps its `/`:
 * `[""]` of `/*.md` is `/`, not `""` (= `cwd`), and `["C:"]` of `C:/*.md` is `C:/`, not the current directory of the drive `C:`.
 */
const toRootDir = (staticSegments: readonly string[]): string => {
    if (staticSegments.length === 1) {
        const [first] = staticSegments as [string];
        if (first === "") return "/";
        if (/^[A-Za-z]:$/.test(first)) return `${first}/`;
    }
    return staticSegments.join("/");
};

/**
 * The root of an absolute path: a UNC share (`//server/share/`, exactly two slashes and two names without a glob character),
 * a drive (`C:/`), or a run of slashes, which is `/` (`///a` is `/a`, as for Windows and POSIX)
 */
const ABSOLUTE_ROOT = /^(?:\/\/[^/]+\/[^/]+(?:\/|$)|[A-Za-z]:\/|\/+)/;

/**
 * {@link simplifyGlobPattern} without touching the root of an absolute pattern:
 * `//server/share/` keeps its two slashes, and `..` does not remove `C:` of `C:/../src`.
 */
export const simplifyBelowRoot = (pattern: string): string => {
    let match = ABSOLUTE_ROOT.exec(pattern)?.[0] ?? "";
    // A name with a glob character is not a share, as for minimatch: `//home/*/` is `/home/*/`.
    // `(` without `@+!` before it is a character of a name, so `//server/Team (Docs)/` is a share.
    if (match.startsWith("//") && isDynamicPattern(match)) match = "//";
    const rest = pattern.slice(match.length);
    if (rest === "") return pattern;
    // A run of slashes that is not a UNC share is one `/`
    const root = /^\/+$/.test(match) ? "/" : match;
    return root + simplifyGlobPattern(rest);
};
