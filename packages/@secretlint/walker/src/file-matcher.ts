import path from "node:path";
import { STEP_DEAD, STEP_UNSUPPORTED, type GlobStepper } from "./glob-pattern.js";

/**
 * The files that a walk selects, read name by name: the walker gives the name of each directory that it enters,
 * and the name of each file. Each directory has a state, which is made from the state of its parent directory
 * and its name, so the path from the top is not read again for each directory or file.
 */
export type FileMatcher = {
    /** The state of the directory where the walk starts */
    readonly start: unknown;
    /** The state of the subdirectory `name` of the directory of `state`, or null if no file below it can match */
    enter(state: unknown, name: string): unknown;
    /**
     * Whether the file `name` in the directory of `state` is selected.
     * `relativePath` gives the path of the file from the directory of `start`, for a pattern that is not read in parts.
     */
    matches(state: unknown, name: string, relativePath: () => string): boolean;
};

/** Selects every file */
export const MATCH_ALL: FileMatcher = {
    start: true,
    enter: (state) => state,
    matches: () => true,
};

/**
 * Select the files that a glob pattern matches. The state of a directory is the state of the pattern after the path
 * of the directory and `/`. A pattern that is not read in parts ({@link STEP_UNSUPPORTED}) tests the whole path.
 * `prefix` is read before the path of each file, so the pattern can be matched from another directory.
 */
export const globFileMatcher = (stepper: GlobStepper, prefix: string = ""): FileMatcher => {
    let start: number = stepper.start;
    if (prefix !== "") start = stepper.advance(start, prefix);
    return {
        start: start === STEP_DEAD ? null : start,
        enter(state, name) {
            if (state === STEP_UNSUPPORTED) return state;
            let next = stepper.advance(state as number, name);
            if (next >= 0) next = stepper.advance(next, "/");
            return next === STEP_DEAD ? null : next;
        },
        matches(state, name, relativePath) {
            if (state !== STEP_UNSUPPORTED) {
                const next = stepper.advance(state as number, name);
                if (next === STEP_DEAD) return false;
                if (next !== STEP_UNSUPPORTED) {
                    const isMatch = stepper.isMatch(next);
                    if (isMatch !== undefined) return isMatch;
                }
            }
            return stepper.test(prefix + relativePath());
        },
    };
};

/** The state of {@link globFileMatcherFromAbove} in a directory on the way down to `cwd`: how many names of the way it has read */
type OnTheWay = { readonly onTheWay: number };

/**
 * Select the files that a glob pattern matches with their paths from `cwd`, in a walk that starts in a directory above `cwd`.
 * `down` is the names of the directories from the start of the walk down to `cwd`.
 * A file on the way, or below a directory that leaves the way, has a path that starts with `../`,
 * and a file below `cwd` has its path from `cwd`, so an exclusion such as `ignored.md` applies in `cwd`.
 */
export const globFileMatcherFromAbove = (stepper: GlobStepper, down: readonly string[]): FileMatcher => {
    const cwdFromStart = down.join("/");
    const fromCwd = (relativePath: string): string => path.posix.relative(cwdFromStart, relativePath);
    const leave = (state: OnTheWay, name: string): number =>
        stepper.advance(stepper.start, `${"../".repeat(down.length - state.onTheWay)}${name}`);
    return {
        start: { onTheWay: 0 } satisfies OnTheWay,
        enter(state, name) {
            let next: number;
            if (typeof state === "object") {
                const onTheWay = (state as OnTheWay).onTheWay;
                if (name === down[onTheWay]) {
                    return onTheWay + 1 === down.length
                        ? stepper.start
                        : ({ onTheWay: onTheWay + 1 } satisfies OnTheWay);
                }
                next = leave(state as OnTheWay, name);
            } else {
                if (state === STEP_UNSUPPORTED) return state;
                next = stepper.advance(state as number, name);
            }
            if (next >= 0) next = stepper.advance(next, "/");
            return next === STEP_DEAD ? null : next;
        },
        matches(state, name, relativePath) {
            const next =
                typeof state === "object"
                    ? leave(state as OnTheWay, name)
                    : state === STEP_UNSUPPORTED
                      ? STEP_UNSUPPORTED
                      : stepper.advance(state as number, name);
            if (next === STEP_DEAD) return false;
            if (next !== STEP_UNSUPPORTED) {
                const isMatch = stepper.isMatch(next);
                if (isMatch !== undefined) return isMatch;
            }
            return stepper.test(fromCwd(relativePath()));
        },
    };
};

/**
 * Select the files that one of `include` selects and none of `exclusions` selects.
 * The state is the states of the matchers. A directory is entered while `include` can match below it,
 * and an exclusion that can not match below it is skipped there.
 */
export const combineFileMatchers = (
    include: readonly FileMatcher[],
    exclusions: readonly FileMatcher[],
): FileMatcher => {
    if (exclusions.length === 0 && include.length === 1) return include[0] as FileMatcher;
    const matchers = [...include, ...exclusions];
    const includeCount = include.length;
    return {
        start: matchers.map((matcher) => matcher.start),
        enter(state, name) {
            const states = state as unknown[];
            const next: unknown[] = new Array(matchers.length);
            let canMatch = false;
            for (let index = 0; index < matchers.length; index++) {
                const current = states[index];
                const entered = current === null ? null : (matchers[index] as FileMatcher).enter(current, name);
                next[index] = entered;
                if (index < includeCount && entered !== null) canMatch = true;
            }
            return canMatch ? next : null;
        },
        matches(state, name, relativePath) {
            const states = state as unknown[];
            let isIncluded = false;
            for (let index = 0; index < includeCount; index++) {
                const current = states[index];
                if (current !== null && (matchers[index] as FileMatcher).matches(current, name, relativePath)) {
                    isIncluded = true;
                    break;
                }
            }
            if (!isIncluded) return false;
            for (let index = includeCount; index < matchers.length; index++) {
                const current = states[index];
                if (current !== null && (matchers[index] as FileMatcher).matches(current, name, relativePath)) {
                    return false;
                }
            }
            return true;
        },
    };
};
