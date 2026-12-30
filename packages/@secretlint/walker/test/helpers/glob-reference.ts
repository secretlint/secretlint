import path from "node:path";
import { Minimatch } from "minimatch";

/**
 * `path.matchesGlob()` of Node.js matches with the minimatch that Node.js bundles, with these options.
 * minimatch is in devDependencies, in the version that Node.js 22, 24 and 26 bundle,
 * to check the results with the `dot` option, which Node.js does not give.
 */
export const minimatchLikeNode = (pattern: string, dot: boolean): ((path: string) => boolean) => {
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

/**
 * The reference for a pattern. Node.js itself is the reference when `dot` is false.
 * Node.js has no `dot` option, so minimatch is the reference when `dot` is true,
 * and with a Node.js that has no `path.matchesGlob()` (before 22.5.0).
 */
export const referenceOf = (pattern: string, dot: boolean): ((path: string) => boolean) => {
    if (!dot && typeof path.posix.matchesGlob === "function") {
        return (target) => path.posix.matchesGlob(target, pattern);
    }
    return minimatchLikeNode(pattern, dot);
};
