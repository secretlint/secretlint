/**
 * Compile an include pattern (a glob that the user gives to choose files) into a matcher for a relative path.
 *
 * The syntax is the one that picomatch accepts with `{ dot: true }`, which the walker used before:
 * - `*` matches any characters except `/`, and `?` matches one character except `/`.
 * - `**` as a whole segment matches any number of directories, including none. Elsewhere it is the same as `*`.
 * - `[...]` matches one character of a class: ranges, `!` or `^` for negation, and `[:alpha:]` and other POSIX classes.
 *   A class does not match `/`. A class without a range or other special characters, such as `[param]`, also matches its text, as in picomatch.
 * - `{a,b}` matches one of the alternatives, and the alternatives can have braces and wildcards.
 *   `{1..10}`, `{a..e}`, and `{1..10..2}` match the members of a range, as in Bash.
 *   A brace without `,` or a range (`{a}`) and a brace that is not closed match themselves.
 * - `@(a|b)`, `?(a|b)`, `*(a|b)`, and `+(a|b)` match one, zero or one, any number, and one or more of the alternatives.
 *   `!(a|b)` matches any characters except `/` that are not one of the alternatives.
 * - `\` escapes the next character.
 * - `.` at the start of a name is matched by the wildcards, like picomatch with `{ dot: true }`.
 * - A path that is the same as the pattern matches it, and `./` at the start of the pattern is removed, as in picomatch.
 *
 * A character is a UTF-16 code unit, and the case of letters is not folded, as in picomatch.
 *
 * The matcher does not use a regular expression. It simulates the states of the pattern for each character
 * of the path at the same time (a Thompson NFA), so the time of a test is at most
 * (length of the path) × (number of states), without `!(...)`, for any pattern.
 *
 * This module does not depend on Node.js or on other modules.
 */

/** A part of a parsed pattern */
type Node =
    | { readonly type: "char"; readonly code: number }
    /** `?` */
    | { readonly type: "any" }
    /** `[...]` */
    | { readonly type: "class"; readonly test: (code: number) => boolean }
    /** `*`: any characters except `/` */
    | { readonly type: "star" }
    /** `**` as the whole pattern or a whole alternative: any characters */
    | { readonly type: "globstar" }
    /** `**` and the `/` after it: nothing, or any characters that end with `/` */
    | { readonly type: "globstarDirectories" }
    /** `/` and `**` at the end: nothing, or `/` and any characters */
    | { readonly type: "globstarContents" }
    /** Braces and `@()` (min 1, max 1), `?()` (0, 1), `*()` (0, many), and `+()` (1, many) */
    | {
          readonly type: "group";
          readonly alternatives: readonly Sequence[];
          readonly optional: boolean;
          readonly repeat: boolean;
      }
    /** `!(...)` */
    | { readonly type: "not"; readonly alternatives: readonly Sequence[] };
type Sequence = Node[];

const SLASH = 47;

const isUpper = (c: number): boolean => c >= 65 && c <= 90;
const isLower = (c: number): boolean => c >= 97 && c <= 122;
const isDigit = (c: number): boolean => c >= 48 && c <= 57;
const isAlpha = (c: number): boolean => isUpper(c) || isLower(c);
const isGraph = (c: number): boolean => c >= 33 && c <= 126;

/** The classes of `[[:name:]]`. They are for ASCII, like the C locale. */
const POSIX_CLASSES: Record<string, (c: number) => boolean> = {
    alnum: (c) => isAlpha(c) || isDigit(c),
    alpha: (c) => isAlpha(c),
    ascii: (c) => c < 128,
    blank: (c) => c === 32 || c === 9,
    cntrl: (c) => c < 32 || c === 127,
    digit: (c) => isDigit(c),
    graph: (c) => isGraph(c),
    lower: (c) => isLower(c),
    print: (c) => c >= 32 && c <= 126,
    punct: (c) => isGraph(c) && !isAlpha(c) && !isDigit(c),
    space: (c) => c === 32 || (c >= 9 && c <= 13),
    upper: (c) => isUpper(c),
    word: (c) => isAlpha(c) || isDigit(c) || c === 95,
    xdigit: (c) => isDigit(c) || (c >= 65 && c <= 70) || (c >= 97 && c <= 102),
};

/**
 * Parse a character class that starts at `pattern[start]` (`[`).
 * Returns null if the class is not closed or has an unknown `[:name:]`: then `[` matches itself.
 */
const parseClass = (pattern: string, start: number): { test: (code: number) => boolean; end: number } | null => {
    const length = pattern.length;
    let index = start + 1;
    const negated = pattern[index] === "!" || pattern[index] === "^";
    if (negated) index++;
    const singles = new Set<number>();
    const ranges: [number, number][] = [];
    const posixClasses: ((c: number) => boolean)[] = [];
    // `]` just after `[` or `[!` is a member of the class
    let isFirst = true;
    for (;;) {
        if (index >= length) return null;
        let code = pattern.charCodeAt(index);
        if (code === 93 /* ] */ && !isFirst) break;
        isFirst = false;
        if (code === 91 /* [ */ && pattern[index + 1] === ":") {
            const close = pattern.indexOf(":]", index + 2);
            if (close !== -1) {
                const name = pattern.slice(index + 2, close);
                const posixClass = Object.hasOwn(POSIX_CLASSES, name) ? POSIX_CLASSES[name] : undefined;
                if (posixClass === undefined) return null;
                posixClasses.push(posixClass);
                index = close + 2;
                continue;
            }
        }
        if (code === 92 /* \ */) {
            index++;
            if (index >= length) return null;
            code = pattern.charCodeAt(index);
        }
        index++;
        // A range such as `a-z`. `-` before `]` is a member of the class
        if (pattern[index] === "-" && index + 1 < length && pattern[index + 1] !== "]") {
            index++;
            let high = pattern.charCodeAt(index);
            if (high === 92 /* \ */) {
                index++;
                if (index >= length) return null;
                high = pattern.charCodeAt(index);
            }
            index++;
            ranges.push([code, high]);
        } else {
            singles.add(code);
        }
    }
    const isMember = (code: number): boolean => {
        if (singles.has(code)) return true;
        for (const [low, high] of ranges) {
            if (code >= low && code <= high) return true;
        }
        for (const posixClass of posixClasses) {
            if (posixClass(code)) return true;
        }
        return false;
    };
    // A class does not match `/`
    const test = (code: number): boolean => code !== SLASH && isMember(code) !== negated;
    return { test, end: index + 1 };
};

/** The largest number of members of a range such as `{1..100}`. A larger range matches itself. */
const MAX_RANGE_MEMBERS = 10_000;

/**
 * Expand a range in braces (the text between them), as Bash does: `1..10`, `-3..3`, `01..10`, `1..10..2`, `a..e`.
 * Returns null if the text is not a range.
 */
const expandRange = (text: string): string[] | null => {
    const numeric = /^(-?\d+)\.\.(-?\d+)(?:\.\.(-?\d+))?$/.exec(text);
    if (numeric !== null) {
        const [, startText = "", endText = "", stepText] = numeric;
        const start = Number(startText);
        const end = Number(endText);
        const step = Math.abs(stepText === undefined ? 1 : Number(stepText)) || 1;
        if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end)) return null;
        if (Math.floor(Math.abs(end - start) / step) + 1 > MAX_RANGE_MEMBERS) return null;
        // `01..10` gives `01`, `02`, ..., as Bash does when an end starts with 0
        const isPadded = (value: string): boolean => /^-?0\d/.test(value);
        const width = isPadded(startText) || isPadded(endText) ? Math.max(startText.length, endText.length) : 0;
        const members: string[] = [];
        const direction = start <= end ? 1 : -1;
        for (let value = start; direction === 1 ? value <= end : value >= end; value += step * direction) {
            const digits = String(Math.abs(value));
            const sign = value < 0 ? "-" : "";
            members.push(sign + digits.padStart(width - sign.length, "0"));
        }
        return members;
    }
    const alphabetic = /^([A-Za-z])\.\.([A-Za-z])(?:\.\.(-?\d+))?$/.exec(text);
    if (alphabetic !== null) {
        const [, startText = "", endText = "", stepText] = alphabetic;
        const start = startText.charCodeAt(0);
        const end = endText.charCodeAt(0);
        const step = Math.abs(stepText === undefined ? 1 : Number(stepText)) || 1;
        const members: string[] = [];
        const direction = start <= end ? 1 : -1;
        for (let code = start; direction === 1 ? code <= end : code >= end; code += step * direction) {
            members.push(String.fromCharCode(code));
        }
        return members;
    }
    return null;
};

/** The content of a class that picomatch also matches as text: no character that is special in a regular expression */
const LITERAL_CLASS_RE = /^[^-*+?.^${}(|)[\]\\]+$/;

const EXTGLOB_CHARACTERS = new Set(["@", "?", "*", "+", "!"]);

/**
 * Find the pairs of braces and of the parentheses of `@(`, `?(`, `*(`, `+(`, and `!(`.
 * Other parentheses are paired too, but they are not in the map.
 * Returns a map from the index of an opening character to the index of its closing one.
 * Escaped characters and the characters in a class are skipped. An opening character without a closing one is not in the map.
 */
const findPairs = (pattern: string): Map<number, number> => {
    /** Call `visit` with the index of each character that is not escaped and not in a class */
    const scan = (visit: (character: string, index: number) => void): void => {
        let index = 0;
        while (index < pattern.length) {
            const character = pattern[index] as string;
            if (character === "\\") {
                index += 2;
                continue;
            }
            if (character === "[") {
                const parsed = parseClass(pattern, index);
                if (parsed !== null) {
                    index = parsed.end;
                    continue;
                }
            }
            visit(character, index);
            index++;
        }
    };
    // The braces first, so that a `{` that is not closed does not hide the `)` of an extglob: `@(draft{|src)`
    const pairs = new Map<number, number>();
    const braces: number[] = [];
    scan((character, index) => {
        if (character === "{") {
            braces.push(index);
        } else if (character === "}") {
            const openIndex = braces.pop();
            if (openIndex !== undefined) pairs.set(openIndex, index);
        }
    });
    const closingBraces = new Map<number, number>();
    for (const [openIndex, closeIndex] of pairs) closingBraces.set(closeIndex, openIndex);
    // Then the parentheses, in the paired braces.
    // A `(` without an extglob character is pushed too, so that its `)` does not close an extglob:
    // `@((group)|test)`. It is not recorded as a pair, and it matches itself.
    const stack: number[] = [];
    scan((character, index) => {
        if (character === "(" || (character === "{" && pairs.has(index))) {
            stack.push(index);
        } else if (character === ")") {
            // Only the `(` on the top closes: a `)` in braces does not close a `(` before the braces
            const openIndex = stack[stack.length - 1];
            if (openIndex !== undefined && pattern[openIndex] === "(") {
                stack.pop();
                if (openIndex > 0 && EXTGLOB_CHARACTERS.has(pattern[openIndex - 1] as string)) {
                    pairs.set(openIndex, index);
                }
            }
        } else if (character === "}") {
            const openIndex = closingBraces.get(index);
            if (openIndex !== undefined) {
                // The `(` after the `{` are not closed
                stack.length = stack.lastIndexOf(openIndex);
            }
        }
    });
    return pairs;
};

/**
 * Parse `pattern[start..end)`.
 * `separator` is the character that separates the alternatives of the group that the part is in:
 * none for the whole pattern, `,` for braces, and `|` for `@(...)` and the others.
 */
const parseAlternatives = (
    pattern: string,
    pairs: ReadonlyMap<number, number>,
    start: number,
    end: number,
    separator: "," | "|" | undefined,
): Sequence[] => {
    const alternatives: Sequence[] = [];
    let sequence: Sequence = [];
    let sequenceStart = start;
    let index = start;
    // `**` is special only between the boundaries of a segment: `/`, and the start and the end of the pattern.
    // In braces, the start and the end of an alternative are boundaries too, as in picomatch.
    // In `@(...)` and the others, they are not.
    const isAfterBoundary = (at: number): boolean =>
        at === sequenceStart ? separator !== "|" : pattern[at - 1] === "/";
    const isBeforeBoundary = (at: number): boolean =>
        at === end || pattern[at] === separator ? separator !== "|" : pattern[at] === "/";
    while (index < end) {
        const character = pattern[index] as string;
        const code = pattern.charCodeAt(index);
        if (character === separator) {
            alternatives.push(sequence);
            sequence = [];
            index++;
            sequenceStart = index;
            continue;
        }
        if (character === "\\") {
            if (index + 1 < end) {
                sequence.push({ type: "char", code: pattern.charCodeAt(index + 1) });
                index += 2;
            } else {
                sequence.push({ type: "char", code });
                index++;
            }
            continue;
        }
        if (EXTGLOB_CHARACTERS.has(character) && pattern[index + 1] === "(") {
            const close = pairs.get(index + 1);
            if (close !== undefined && close < end) {
                const inner = parseAlternatives(pattern, pairs, index + 2, close, "|");
                if (character === "!") {
                    sequence.push({ type: "not", alternatives: inner });
                } else {
                    sequence.push({
                        type: "group",
                        alternatives: inner,
                        optional: character === "?" || character === "*",
                        repeat: character === "*" || character === "+",
                    });
                }
                index = close + 1;
                continue;
            }
        }
        if (character === "{") {
            const close = pairs.get(index);
            if (close !== undefined && close < end) {
                const inner = parseAlternatives(pattern, pairs, index + 1, close, ",");
                const range = inner.length === 1 ? expandRange(pattern.slice(index + 1, close)) : null;
                if (inner.length > 1 || range !== null) {
                    const alternativesOfGroup =
                        range === null
                            ? inner
                            : range.map((member) =>
                                  Array.from(member, (c): Node => ({ type: "char", code: c.charCodeAt(0) })),
                              );
                    sequence.push({ type: "group", alternatives: alternativesOfGroup, optional: false, repeat: false });
                    index = close + 1;
                    continue;
                }
                // `{a}` matches `{a}`. The part between the braces keeps its wildcards
                sequence.push({ type: "char", code });
                sequence.push(...(inner[0] as Sequence));
                sequence.push({ type: "char", code: pattern.charCodeAt(close) });
                index = close + 1;
                continue;
            }
        }
        if (character === "[") {
            const parsed = parseClass(pattern, index);
            if (parsed !== null && parsed.end <= end) {
                const content = pattern.slice(index + 1, parsed.end - 1);
                if (LITERAL_CLASS_RE.test(content)) {
                    // picomatch also matches the text of a class without range or other special characters,
                    // so `[param]` matches the directory `[param]` of a route as well as one of `p`, `a`, `r`, and `m`
                    const literal: Node[] = [];
                    for (let at = index; at < parsed.end; at++)
                        literal.push({ type: "char", code: pattern.charCodeAt(at) });
                    sequence.push({
                        type: "group",
                        alternatives: [[{ type: "class", test: parsed.test }], literal],
                        optional: false,
                        repeat: false,
                    });
                } else {
                    sequence.push({ type: "class", test: parsed.test });
                }
                index = parsed.end;
                continue;
            }
        }
        if (character === "?") {
            sequence.push({ type: "any" });
            index++;
            continue;
        }
        if (character === "*") {
            const starStart = index;
            while (index < end && pattern[index] === "*" && pattern[index + 1] !== "(") index++;
            if (index === starStart) {
                // `*(` without a closing parenthesis
                index++;
                sequence.push({ type: "star" });
                continue;
            }
            const isBeforeGroup =
                index < end && (pattern[index] === "{" || (pattern[index] === "@" && pattern[index + 1] === "("));
            if (index - starStart === 2 && isAfterBoundary(starStart) && isBeforeGroup) {
                // picomatch matches any characters, `/` too, with `**` before a brace or `@(`: `**{a,b}` matches `x/a`.
                // It does not do it before `+(` and the other extglobs.
                sequence.push({ type: "globstar" });
                continue;
            }
            if (index - starStart !== 2 || !isAfterBoundary(starStart) || !isBeforeBoundary(index)) {
                // `**` that is not a whole segment, and three or more `*`, are the same as `*`, as in picomatch
                sequence.push({ type: "star" });
                continue;
            }
            const isInBraces = separator === ",";
            // `**/**` is the same as `**`
            while (sequence[sequence.length - 1]?.type === "globstarDirectories") sequence.pop();
            if (index < end && pattern[index] === "/" && !(isInBraces && starStart === sequenceStart)) {
                // `**/` also matches no directory. In braces, picomatch does it only after `/`: `{**/a,b}` does not match `a`
                sequence.push({ type: "globstarDirectories" });
                index++;
                continue;
            }
            const previous = sequence[sequence.length - 1];
            const beforePrevious = sequence[sequence.length - 2];
            if (
                !isInBraces &&
                previous !== undefined &&
                previous.type === "char" &&
                previous.code === SLASH &&
                beforePrevious?.type !== "star"
            ) {
                // `/**` at the end also matches the directory itself, as in picomatch.
                // picomatch does not do it after `*` (`a/*/**` does not match `a/b`), nor in braces.
                sequence.pop();
                sequence.push({ type: "globstarContents" });
            } else {
                sequence.push({ type: "globstar" });
            }
            continue;
        }
        sequence.push({ type: "char", code });
        index++;
    }
    alternatives.push(sequence);
    return alternatives;
};

// The kinds of the states of the automaton
/** Matches the character `argument[state]` */
const S_CHAR = 0;
/** Matches any character except `/` */
const S_ANY = 1;
/** Matches any character */
const S_ANY_WITH_SLASH = 2;
/** Matches a character of the class `classes[argument[state]]` */
const S_CLASS = 3;
/** Goes to `next[state]` and `next2[state]` without a character */
const S_SPLIT = 4;
/** `!(...)`: the sub-automaton `argument[state]` must not match the characters it skips */
const S_NOT = 5;
/** The end of the pattern */
const S_MATCH = 6;

/** The states of a compiled pattern, in parallel arrays */
type Automaton = {
    kinds: number[];
    arguments_: number[];
    next: number[];
    next2: number[];
    classes: ((code: number) => boolean)[];
    /** The start and the match state of each `!(...)` */
    subAutomata: { start: number; match: number }[];
};

const addState = (automaton: Automaton, kind: number, argument = 0, next = -1, next2 = -1): number => {
    automaton.kinds.push(kind);
    automaton.arguments_.push(argument);
    automaton.next.push(next);
    automaton.next2.push(next2);
    return automaton.kinds.length - 1;
};

/** Compile the alternatives into states that go to `next` after a match. Returns the start state. */
const compileAlternatives = (automaton: Automaton, alternatives: readonly Sequence[], next: number): number => {
    let start = compileSequence(automaton, alternatives[alternatives.length - 1] as Sequence, next);
    for (let index = alternatives.length - 2; index >= 0; index--) {
        const alternative = compileSequence(automaton, alternatives[index] as Sequence, next);
        start = addState(automaton, S_SPLIT, 0, alternative, start);
    }
    return start;
};

/** Compile the nodes from the end, so each state knows the state after it. Returns the start state. */
const compileSequence = (automaton: Automaton, sequence: Sequence, next: number): number => {
    let current = next;
    for (let index = sequence.length - 1; index >= 0; index--) {
        const node = sequence[index] as Node;
        switch (node.type) {
            case "char":
                current = addState(automaton, S_CHAR, node.code, current);
                break;
            case "any":
                current = addState(automaton, S_ANY, 0, current);
                break;
            case "class":
                automaton.classes.push(node.test);
                current = addState(automaton, S_CLASS, automaton.classes.length - 1, current);
                break;
            case "star":
            case "globstar": {
                const loop = addState(automaton, S_SPLIT, 0, -1, current);
                const character = addState(automaton, node.type === "star" ? S_ANY : S_ANY_WITH_SLASH, 0, loop);
                automaton.next[loop] = character;
                current = loop;
                break;
            }
            case "globstarDirectories": {
                // nothing, or any characters and `/`
                const slash = addState(automaton, S_CHAR, SLASH, current);
                const loop = addState(automaton, S_SPLIT, 0, -1, slash);
                const character = addState(automaton, S_ANY_WITH_SLASH, 0, loop);
                automaton.next[loop] = character;
                current = addState(automaton, S_SPLIT, 0, current, loop);
                break;
            }
            case "globstarContents": {
                // nothing, or `/` and any characters
                const loop = addState(automaton, S_SPLIT, 0, -1, current);
                const character = addState(automaton, S_ANY_WITH_SLASH, 0, loop);
                automaton.next[loop] = character;
                const slash = addState(automaton, S_CHAR, SLASH, loop);
                current = addState(automaton, S_SPLIT, 0, current, slash);
                break;
            }
            case "group": {
                if (node.repeat) {
                    // The alternatives go back to `loop`, which can leave to `current`
                    const loop = addState(automaton, S_SPLIT, 0, -1, current);
                    const body = compileAlternatives(automaton, node.alternatives, loop);
                    automaton.next[loop] = body;
                    current = node.optional ? loop : body;
                } else {
                    const body = compileAlternatives(automaton, node.alternatives, current);
                    current = node.optional ? addState(automaton, S_SPLIT, 0, body, current) : body;
                }
                break;
            }
            case "not": {
                const match = addState(automaton, S_MATCH);
                const start = compileAlternatives(automaton, node.alternatives, match);
                automaton.subAutomata.push({ start, match });
                current = addState(automaton, S_NOT, automaton.subAutomata.length - 1, current);
                break;
            }
        }
    }
    return current;
};

/**
 * Run the automaton from `start` on `text[from..to)`.
 * Returns the positions where the state `match` is reached, as a list of flags indexed by position - `from`.
 * With `stopAtSlash`, the run stops before the first `/` after `from`.
 */
const run = (
    automaton: Automaton,
    start: number,
    match: number,
    text: string,
    from: number,
    to: number,
): Uint8Array => {
    const { kinds, arguments_, next, next2, classes, subAutomata } = automaton;
    const stateCount = kinds.length;
    const reached = new Uint8Array(to - from + 1);
    // The states to process at each position. A `!(...)` adds states at a later position.
    const later = new Map<number, number[]>();
    // The position at which each state was added to the current list, to add it once
    const addedAt = new Int32Array(stateCount).fill(-1);
    let current: number[] = [];
    let following: number[] = [];
    const stack: number[] = [];
    /** Add `state` and the states after it without a character to `list`, at `position` */
    const addClosure = (list: number[], state: number, position: number): void => {
        stack.push(state);
        while (stack.length > 0) {
            const s = stack.pop() as number;
            if (s < 0 || addedAt[s] === position) continue;
            addedAt[s] = position;
            const kind = kinds[s] as number;
            if (kind === S_SPLIT) {
                // `next2` is pushed first, so `next` is processed first
                stack.push(next2[s] as number, next[s] as number);
            } else if (kind === S_MATCH) {
                if (s === match) reached[position - from] = 1;
            } else if (kind === S_NOT) {
                // The characters until the next `/` that the alternatives do not match
                let segmentEnd = text.indexOf("/", position);
                if (segmentEnd === -1 || segmentEnd > to) segmentEnd = to;
                const sub = subAutomata[arguments_[s] as number] as { start: number; match: number };
                const subReached = run(automaton, sub.start, sub.match, text, position, segmentEnd);
                for (let end = position; end <= segmentEnd; end++) {
                    if (subReached[end - position] === 1) continue;
                    if (end === position) {
                        stack.push(next[s] as number);
                    } else {
                        let list = later.get(end);
                        if (list === undefined) {
                            list = [];
                            later.set(end, list);
                        }
                        list.push(next[s] as number);
                    }
                }
            } else {
                list.push(s);
            }
        }
    };
    addClosure(current, start, from);
    for (let position = from; position < to; position++) {
        const code = text.charCodeAt(position);
        following = [];
        const nextPosition = position + 1;
        for (const s of current) {
            const kind = kinds[s] as number;
            const matched =
                kind === S_CHAR
                    ? code === arguments_[s]
                    : kind === S_ANY
                      ? code !== SLASH
                      : kind === S_ANY_WITH_SLASH
                        ? true
                        : (classes[arguments_[s] as number] as (code: number) => boolean)(code);
            if (matched) addClosure(following, next[s] as number, nextPosition);
        }
        const added = later.get(nextPosition);
        if (added !== undefined) {
            later.delete(nextPosition);
            for (const s of added) addClosure(following, s, nextPosition);
        }
        current = following;
        if (current.length === 0 && later.size === 0) break;
    }
    return reached;
};

/** The largest number of states of the deterministic automaton. A pattern that needs more is run by {@link run}. */
const MAX_DFA_STATES = 2_000;

/**
 * A deterministic automaton that is built while paths are tested (a lazy DFA).
 * A state of it is a set of the states of the automaton that can be active at the same time,
 * so a test reads each character of a path once, with one lookup in a table.
 * Characters that all states treat in the same way have the same number (an alphabet class).
 * Returns null if the pattern has `!(...)`, which the deterministic automaton can not express.
 */
const createLazyDfa = (automaton: Automaton, start: number, match: number): ((text: string) => boolean) | null => {
    const { kinds, arguments_, next, next2, classes } = automaton;
    if (automaton.subAutomata.length > 0) return null;
    // The states that read a character
    const readers: number[] = [];
    for (let s = 0; s < kinds.length; s++) {
        const kind = kinds[s];
        if (kind === S_CHAR || kind === S_ANY || kind === S_ANY_WITH_SLASH || kind === S_CLASS) readers.push(s);
    }
    const accepts = (s: number, code: number): boolean => {
        const kind = kinds[s];
        return kind === S_CHAR
            ? code === arguments_[s]
            : kind === S_ANY
              ? code !== SLASH
              : kind === S_ANY_WITH_SLASH
                ? true
                : (classes[arguments_[s] as number] as (code: number) => boolean)(code);
    };
    // The alphabet class of a character: characters that the same readers accept have the same class
    const classBySignature = new Map<string, number>();
    const signatures: Uint8Array[] = [];
    const classOf = (code: number): number => {
        const signature = new Uint8Array(readers.length);
        let key = "";
        for (let index = 0; index < readers.length; index++) {
            const accepted = accepts(readers[index] as number, code);
            signature[index] = accepted ? 1 : 0;
            key += accepted ? "1" : "0";
        }
        let classId = classBySignature.get(key);
        if (classId === undefined) {
            classId = signatures.length;
            classBySignature.set(key, classId);
            signatures.push(signature);
        }
        return classId;
    };
    const asciiClasses = new Int32Array(128);
    for (let code = 0; code < 128; code++) asciiClasses[code] = classOf(code);
    const otherClasses = new Map<number, number>();
    const readerIndex = new Int32Array(kinds.length).fill(-1);
    readers.forEach((s, index) => {
        readerIndex[s] = index;
    });

    // The states of the deterministic automaton: the readers in each, and whether the pattern is matched
    const dfaReaders: number[][] = [];
    const dfaIsMatch: number[] = [];
    // A state without readers can not read more characters
    const dfaIsDead: number[] = [];
    const dfaByKey = new Map<string, number>();
    // The transitions: `table[dfaState * width + classId]`. -1 is not computed yet.
    // The table is made larger when a state or a class of a non-ASCII character is added.
    let width = 0;
    let table = new Int32Array(0);
    const resize = (stateCount: number, classCount: number): void => {
        if (stateCount * width <= table.length && classCount <= width) return;
        const newWidth = Math.max(width, classCount + 4);
        const newTable = new Int32Array(Math.max(stateCount * 2, 8) * newWidth).fill(-1);
        const oldStateCount = width === 0 ? 0 : table.length / width;
        for (let state = 0; state < oldStateCount; state++) {
            newTable.set(table.subarray(state * width, (state + 1) * width), state * newWidth);
        }
        width = newWidth;
        table = newTable;
    };
    const addedAt = new Int32Array(kinds.length).fill(-1);
    let closureId = 0;
    const stack: number[] = [];
    /** The state of the deterministic automaton for the states in `starts` and the states after them without a character */
    const stateOf = (starts: readonly number[]): number => {
        closureId++;
        const found: number[] = [];
        let isMatch = false;
        for (const first of starts) {
            stack.push(first);
            while (stack.length > 0) {
                const s = stack.pop() as number;
                if (s < 0 || addedAt[s] === closureId) continue;
                addedAt[s] = closureId;
                const kind = kinds[s];
                if (kind === S_SPLIT) {
                    stack.push(next2[s] as number, next[s] as number);
                } else if (kind === S_MATCH) {
                    if (s === match) isMatch = true;
                } else {
                    found.push(s);
                }
            }
        }
        found.sort((a, b) => a - b);
        const key = `${isMatch ? 1 : 0}:${found.join(",")}`;
        let id = dfaByKey.get(key);
        if (id === undefined) {
            id = dfaReaders.length;
            dfaByKey.set(key, id);
            dfaReaders.push(found);
            dfaIsMatch.push(isMatch ? 1 : 0);
            dfaIsDead.push(found.length === 0 ? 1 : 0);
            resize(dfaReaders.length, signatures.length);
        }
        return id;
    };
    const startState = stateOf([start]);
    const transition = (state: number, classId: number): number => {
        const signature = signatures[classId] as Uint8Array;
        const targets: number[] = [];
        for (const s of dfaReaders[state] as number[]) {
            if (signature[readerIndex[s] as number] === 1) targets.push(next[s] as number);
        }
        return stateOf(targets);
    };
    return (text) => {
        let state = startState;
        const length = text.length;
        // Local copies, which are faster than the variables of the closure. They change only when a transition is added
        let currentTable = table;
        let currentWidth = width;
        for (let position = 0; position < length; position++) {
            const code = text.charCodeAt(position);
            let classId: number;
            if (code < 128) {
                classId = asciiClasses[code] as number;
            } else {
                let cached = otherClasses.get(code);
                if (cached === undefined) {
                    cached = classOf(code);
                    otherClasses.set(code, cached);
                }
                classId = cached;
            }
            let nextState = classId < currentWidth ? (currentTable[state * currentWidth + classId] as number) : -1;
            if (nextState === -1) {
                if (dfaReaders.length >= MAX_DFA_STATES) {
                    return run(automaton, start, match, text, 0, length)[length] === 1;
                }
                resize(dfaReaders.length, signatures.length);
                nextState = transition(state, classId);
                table[state * width + classId] = nextState;
                currentTable = table;
                currentWidth = width;
            }
            state = nextState;
            // No more characters can be read: the pattern matches only if this is the last one
            if (dfaIsDead[state] === 1) return position === length - 1 && dfaIsMatch[state] === 1;
        }
        return dfaIsMatch[state] === 1;
    };
};

/** A matcher of an include pattern */
export type IncludeGlob = (path: string) => boolean;

/**
 * Compile an include pattern into a matcher for a relative path with `/` as the separator.
 * See the comment of this module for the syntax.
 */
export const compileIncludeGlob = (pattern: string): IncludeGlob => {
    // `./` at the start is removed, as in picomatch. The paths are relative and do not start with it
    let body = pattern;
    while (body.startsWith("./")) body = body.slice(2);
    const pairs = findPairs(body);
    const alternatives = parseAlternatives(body, pairs, 0, body.length, undefined);
    const automaton: Automaton = { kinds: [], arguments_: [], next: [], next2: [], classes: [], subAutomata: [] };
    const match = addState(automaton, S_MATCH);
    const start = compileAlternatives(automaton, alternatives, match);
    const dfa = createLazyDfa(automaton, start, match);
    if (dfa !== null) {
        return (path) => path === pattern || dfa(path);
    }
    return (path) => path === pattern || run(automaton, start, match, path, 0, path.length)[path.length] === 1;
};
