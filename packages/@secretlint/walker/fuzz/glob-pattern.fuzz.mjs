// A fuzz target of Jazzer.js: `pnpm run fuzz` runs it. See README.md in this directory.
import {
    compileGlobPattern,
    compileGlobStepper,
    GlobPatternError,
    STEP_DEAD,
    STEP_UNSUPPORTED,
} from "../module/glob-pattern.js";

const fail = (message, pattern, target) => {
    throw new Error(`${message}\npattern: ${JSON.stringify(pattern)}\npath: ${JSON.stringify(target)}`);
};

const compile = (pattern, dot) => {
    try {
        return compileGlobStepper(pattern, { dot });
    } catch (error) {
        // A pattern over a limit. Any other error is a bug.
        if (error instanceof GlobPatternError) return null;
        throw error;
    }
};

/**
 * The input is a pattern in the first line, and a path in each of the next lines.
 * For any input:
 * - the pattern is compiled or is a GlobPatternError, within the time limit of the run
 * - reading a path in parts gives the result of testing the whole path
 * - `dot: true` matches every path that `dot: false` matches
 * @param {Buffer} data
 */
export function fuzz(data) {
    const [pattern = "", ...targets] = data.toString("utf8").split("\n");
    const withDot = compile(pattern, true);
    const withoutDot = compile(pattern, false);
    if (withDot === null || withoutDot === null) {
        if (withDot !== withoutDot) fail("the pattern is over a limit only with one value of `dot`", pattern, "");
        return;
    }
    const matchesWithDot = compileGlobPattern(pattern, { dot: true });
    for (const raw of targets) {
        // A path that the walker tests has no empty name
        const names = raw.split("/").filter((name) => name !== "");
        if (names.length === 0) continue;
        const target = names.join("/");
        const expected = withDot.test(target);
        if (matchesWithDot(target) !== expected) fail("two matchers of the same pattern differ", pattern, target);
        if (withoutDot.test(target) && !expected) fail("matches without `dot`, but not with it", pattern, target);
        for (const stepper of [withDot, withoutDot]) {
            const whole = stepper.test(target);
            let state = stepper.start;
            for (let index = 0; index < names.length && state >= 0; index++) {
                state = stepper.advance(state, index < names.length - 1 ? `${names[index]}/` : names[index]);
            }
            if (state === STEP_UNSUPPORTED) continue;
            const stepped = state === STEP_DEAD ? false : stepper.isMatch(state);
            if (stepped !== whole) fail(`read in parts: ${stepped}, as a whole: ${whole}`, pattern, target);
        }
    }
}
