/**
 * Glob patterns that select the files to walk, such as the file arguments of the secretlint CLI.
 *
 * # Syntax
 *
 * The syntax is the one of `path.matchesGlob()` of Node.js, which is the one of minimatch
 * with the options Node.js gives it. See "Glob patterns" in the README of this package.
 *
 * - `\` is a path separator, not an escape character
 * - `{a,b}`, `{1..3}` and `{a..e}` are expanded first, before anything else is read
 * - a pattern is split at `/`. `**` as a whole segment matches any number of segments
 * - in a segment: `*`, `?`, `[abc]`, `[a-z]`, `[!abc]`, `[^abc]`, `[[:alpha:]]`,
 *   and `?(a|b)`, `*(a|b)`, `+(a|b)`, `@(a|b)`, `!(a|b)`
 *
 * There are two differences from Node.js:
 *
 * - the `dot` option: when true, `*`, `?`, `[...]` and `**` also match a name that starts with `.`
 * - matching is case-sensitive on every platform
 *
 * This is not the syntax of the ignore rules (`gitignore-pattern.ts`), which is the one of `.gitignore`.
 *
 * # Time and memory
 *
 * A pattern is not converted into a regular expression, because a regular expression of JavaScript
 * tries the ways to match one after another, which can take a time that grows exponentially
 * with the length of the path (ReDoS).
 * The pattern is compiled into states (an NFA), and all the states that can be active are advanced together,
 * one character of the path at a time. The time of a test is at most (states of the pattern) x (length of the path).
 * The sets of active states are kept in a table (a lazy DFA), so a test is one lookup for each character.
 * `!(...)` is a condition on the rest of the segment, which the states that passed it carry in the table.
 * A pattern that the table can not hold is run without it, and the content of a `!(...)` is then tested
 * for all positions of a segment in one pass from the end of the segment.
 *
 * What a pattern can make the matcher build is limited too: the length of a pattern, the number of patterns
 * that braces expand to, the depth of `(...)`, and the number of states. A pattern over a limit is an error
 * ({@link GlobPatternError}, with a code for each limit).
 */

/**
 * Why a pattern is not accepted. The codes do not change when the text of a message changes,
 * so a program tests `error.code` and not `error.message`.
 */
export type GlobPatternErrorCode =
    /** The pattern is longer than {@link MAX_PATTERN_LENGTH} characters */
    | "PATTERN_TOO_LONG"
    /** The pattern has the character U+0000 or U+0001 */
    | "CONTROL_CHARACTER"
    /** The braces of the pattern expand to more than {@link MAX_BRACE_EXPANSIONS} patterns */
    | "TOO_MANY_BRACE_EXPANSIONS"
    /** Braces are nested too deep in braces */
    | "BRACES_TOO_DEEP"
    /** `(...)` is nested too deep in `(...)` */
    | "GROUPS_TOO_DEEP"
    /** A segment has too many `!(...)` */
    | "TOO_MANY_NEGATIONS"
    /** What the pattern is compiled into is too large */
    | "PATTERN_TOO_COMPLEX";

/** A pattern over a limit, or one that can not be a glob pattern */
export class GlobPatternError extends Error {
    /** Why the pattern is not accepted */
    readonly code: GlobPatternErrorCode;
    /** The whole pattern, as it was given */
    readonly pattern: string;
    /** The reason in words, which is a part of the message. It can change: test `code`. */
    readonly reason: string;
    constructor(code: GlobPatternErrorCode, reason: string, pattern: string) {
        const shown = pattern.length > 80 ? `${pattern.slice(0, 80)}...` : pattern;
        super(`Invalid glob pattern "${shown}": ${reason}`);
        this.name = "GlobPatternError";
        this.code = code;
        this.pattern = pattern;
        this.reason = reason;
    }
}

/** The largest number of characters of a pattern */
export const MAX_PATTERN_LENGTH = 4096;
/** The largest number of patterns that the braces of a pattern expand to */
export const MAX_BRACE_EXPANSIONS = 1024;
/** The largest number of characters of all patterns that the braces of a pattern expand to */
const MAX_EXPANDED_LENGTH = 262_144;
/** The largest depth of braces in braces */
const MAX_BRACE_DEPTH = 32;
/** `(...)` in `(...)` deeper than this is not an extglob, as in minimatch (`maxExtglobRecursion`) */
const EXTGLOB_DEPTH = 2;
/** The largest depth of `(...)`, including the ones minimatch merges into the outer one */
const MAX_GROUP_DEPTH = 16;
/** The largest number of `!(...)` in a segment, counted after what follows each is copied into it (1, 3, 7, 15 for 1, 2, 3, 4 in a row) */
const MAX_NEGATIONS = 32;
/** The largest number of states of a pattern */
const MAX_STATES = 50_000;
/**
 * The largest number of states of a pattern with `!(...)`.
 * Such a pattern is run with all active states for each character, without the table of the fast matcher,
 * so the number of states is what the time of a test grows with.
 */
const MAX_STATES_WITH_NEGATION = 5000;

const SLASH = 47;
const DOT = 46;

// Stand-ins for `{` and `}` that are not braces, while braces are expanded. A pattern can not have them.
const LITERAL_OPEN = "\u0001";
const LITERAL_CLOSE = "\u0000";

// ---------------------------------------------------------------------------------------------
// Brace expansion. The rules are the ones of the `brace-expansion` package, which minimatch uses.
// ---------------------------------------------------------------------------------------------

/** The first `{` with its `}`, as the `balanced-match` package finds it */
const findBraces = (text: string): { pre: string; body: string; post: string } | null => {
    let openIndex = text.indexOf("{");
    let closeIndex = text.indexOf("}", openIndex + 1);
    if (openIndex < 0 || closeIndex <= 0) return null;
    const opens: number[] = [];
    let left = text.length;
    let right = -1;
    let result: [number, number] | null = null;
    let index = openIndex;
    while (index >= 0 && result === null) {
        if (index === openIndex) {
            opens.push(index);
            openIndex = text.indexOf("{", index + 1);
        } else if (opens.length === 1) {
            result = [opens.pop() as number, closeIndex];
        } else {
            const open = opens.pop();
            if (open !== undefined && open < left) {
                left = open;
                right = closeIndex;
            }
            closeIndex = text.indexOf("}", index + 1);
        }
        index = openIndex < closeIndex && openIndex >= 0 ? openIndex : closeIndex;
    }
    if (result === null && opens.length > 0 && right >= 0) result = [left, right];
    if (result === null) return null;
    return {
        pre: text.slice(0, result[0]),
        body: text.slice(result[0] + 1, result[1]),
        post: text.slice(result[1] + 1),
    };
};

/** Split at the `,` that are not in braces */
const splitCommaParts = (text: string): string[] => {
    const parts: string[] = [];
    let rest = text;
    let carry: string | null = null;
    for (;;) {
        if (rest === "") {
            if (carry === null) parts.push("");
            else parts.push(carry);
            return parts;
        }
        const found = findBraces(rest);
        const pieces = (found === null ? rest : found.pre).split(",");
        if (carry !== null) pieces[0] = carry + (pieces[0] as string);
        if (found === null) {
            parts.push(...pieces);
            return parts;
        }
        const last = `${pieces.pop() as string}{${found.body}}`;
        parts.push(...pieces);
        if (found.post.length === 0) {
            parts.push(last);
            return parts;
        }
        carry = last;
        rest = found.post;
    }
};

const NUMERIC_SEQUENCE_RE = /^-?\d+\.\.-?\d+(?:\.\.-?\d+)?$/;
const ALPHA_SEQUENCE_RE = /^[a-zA-Z]\.\.[a-zA-Z](?:\.\.-?\d+)?$/;
const PADDED_RE = /^-?0\d/;
// `{a},b}`: the first `}` is not a brace
const COMMA_AFTER_RE = /,(?!,).*\}/;

const toNumber = (text: string): number =>
    Number.isNaN(Number(text)) ? text.charCodeAt(0) : Number.parseInt(text, 10);

type Expansion = { pattern: string; count: number; length: number };

const expandSequence = (body: string, isAlpha: boolean, expansion: Expansion): string[] => {
    const parts = body.split("..");
    const first = parts[0] as string;
    const second = parts[1] as string;
    const from = toNumber(first);
    const to = toNumber(second);
    const width = Math.max(first.length, second.length);
    let step = parts[2] === undefined ? 1 : Math.max(Math.abs(toNumber(parts[2])), 1);
    const isReverse = to < from;
    if (isReverse) step = -step;
    const isPadded = parts.some((part) => PADDED_RE.test(part));
    if (Math.floor(Math.abs(to - from) / Math.abs(step)) + 1 > MAX_BRACE_EXPANSIONS) {
        throw new GlobPatternError(
            "TOO_MANY_BRACE_EXPANSIONS",
            `braces expand to more than ${MAX_BRACE_EXPANSIONS} patterns`,
            expansion.pattern,
        );
    }
    const values: string[] = [];
    for (let value = from; isReverse ? value >= to : value <= to; value += step) {
        if (isAlpha) {
            const character = String.fromCharCode(value);
            values.push(character === "\\" ? "" : character);
            continue;
        }
        let text = String(value);
        if (isPadded) {
            const need = width - text.length;
            if (need > 0) {
                const zeros = "0".repeat(need);
                text = value < 0 ? `-${zeros}${text.slice(1)}` : zeros + text;
            }
        }
        values.push(text);
    }
    return values;
};

const combine = (
    prefixes: readonly string[],
    middle: string,
    values: readonly string[],
    dropEmpties: boolean,
    expansion: Expansion,
): string[] => {
    const out: string[] = [];
    for (const prefix of prefixes) {
        for (const value of values) {
            const text = prefix + middle + value;
            if (dropEmpties && text === "") continue;
            expansion.count++;
            expansion.length += text.length;
            if (expansion.count > MAX_BRACE_EXPANSIONS * 8 || expansion.length > MAX_EXPANDED_LENGTH * 8) {
                throw new GlobPatternError(
                    "TOO_MANY_BRACE_EXPANSIONS",
                    `braces expand to more than ${MAX_BRACE_EXPANSIONS} patterns`,
                    expansion.pattern,
                );
            }
            out.push(text);
        }
    }
    return out;
};

const expandBraceText = (input: string, isTopLevel: boolean, depth: number, expansion: Expansion): string[] => {
    if (depth > MAX_BRACE_DEPTH) {
        throw new GlobPatternError(
            "BRACES_TOO_DEEP",
            `braces are nested deeper than ${MAX_BRACE_DEPTH}`,
            expansion.pattern,
        );
    }
    let text = input;
    let isTop = isTopLevel;
    let prefixes: string[] = [""];
    let dropEmpties = false;
    let isFirstGroup = true;
    for (;;) {
        const found = findBraces(text);
        if (found === null) return combine(prefixes, text, [""], dropEmpties, expansion);
        const { pre, body, post } = found;
        if (pre.endsWith("$")) {
            // `${...}` is not expanded
            prefixes = combine(prefixes, `${pre}{${body}}`, [""], dropEmpties && post.length === 0, expansion);
            isFirstGroup = false;
            if (post.length === 0) break;
            text = post;
            continue;
        }
        const isNumeric = NUMERIC_SEQUENCE_RE.test(body);
        const isAlpha = ALPHA_SEQUENCE_RE.test(body);
        const isSequence = isNumeric || isAlpha;
        if (!isSequence && !body.includes(",")) {
            if (COMMA_AFTER_RE.test(post)) {
                text = `${pre}{${body}${LITERAL_CLOSE}${post}`;
                isTop = true;
                continue;
            }
            return combine(prefixes, `${pre}{${body}}${post}`, [""], dropEmpties, expansion);
        }
        if (isFirstGroup) {
            dropEmpties = isTop && !isSequence;
            isFirstGroup = false;
        }
        let values: string[];
        if (isSequence) {
            values = expandSequence(body, isAlpha, expansion);
        } else {
            let members = splitCommaParts(body);
            if (members.length === 1) {
                // `x{{a,b}}y` is `x{a}y` and `x{b}y`
                members = expandBraceText(members[0] as string, false, depth + 1, expansion).map(
                    (member) => `{${member}}`,
                );
                if (members.length === 1) {
                    prefixes = combine(
                        prefixes,
                        pre + (members[0] as string),
                        [""],
                        dropEmpties && post.length === 0,
                        expansion,
                    );
                    if (post.length === 0) break;
                    text = post;
                    continue;
                }
            }
            values = [];
            for (const member of members) values.push(...expandBraceText(member, false, depth + 1, expansion));
        }
        prefixes = combine(prefixes, pre, values, dropEmpties && post.length === 0, expansion);
        if (post.length === 0) break;
        text = post;
    }
    return prefixes;
};

// A pattern has braces to expand only if it has `{`, then no other `{`, then `}`
const HAS_BRACES_RE = /\{[^{\n\r\u2028\u2029]*\}/;

/**
 * The patterns that the braces of `pattern` expand to, without duplicates.
 * Throws {@link GlobPatternError} if there are too many.
 */
export const expandBraces = (pattern: string): string[] => {
    if (!HAS_BRACES_RE.test(pattern)) return [pattern];
    const expansion: Expansion = { pattern, count: 0, length: 0 };
    // A pattern that starts with `{}` keeps these two characters
    const text = pattern.startsWith("{}") ? `${LITERAL_OPEN}${LITERAL_CLOSE}${pattern.slice(2)}` : pattern;
    const expanded = expandBraceText(text, true, 0, expansion).map((item) =>
        item.replaceAll(LITERAL_OPEN, "{").replaceAll(LITERAL_CLOSE, "}"),
    );
    const unique = [...new Set(expanded)];
    let length = 0;
    for (const item of unique) length += item.length;
    if (unique.length > MAX_BRACE_EXPANSIONS || length > MAX_EXPANDED_LENGTH) {
        throw new GlobPatternError(
            "TOO_MANY_BRACE_EXPANSIONS",
            `braces expand to more than ${MAX_BRACE_EXPANSIONS} patterns`,
            pattern,
        );
    }
    return unique;
};

// ---------------------------------------------------------------------------------------------
// The segments of a pattern
// ---------------------------------------------------------------------------------------------

const GLOBSTAR = "**";

/**
 * Split a pattern at `/` and make it simpler, as minimatch does with `optimizationLevel: 2`:
 * empty segments and `.` in the middle are removed, `<name>/..` is removed, and `**` after `**` is removed.
 */
const splitPattern = (pattern: string): string[] => {
    const parts = pattern.split(/\/+/);
    let isChanged = true;
    while (isChanged) {
        isChanged = false;
        for (let index = 0; index < parts.length - 1; index++) {
            if (parts[index] === GLOBSTAR && parts[index + 1] === GLOBSTAR) {
                parts.splice(index + 1, 1);
                index--;
                isChanged = true;
            }
        }
        for (let index = 1; index < parts.length - 1; index++) {
            const part = parts[index];
            if (index === 1 && part === "" && parts[0] === "") continue;
            if (part === "." || part === "") {
                parts.splice(index, 1);
                index--;
                isChanged = true;
            }
        }
        if (parts[0] === "." && parts.length === 2 && (parts[1] === "." || parts[1] === "")) {
            parts.pop();
            isChanged = true;
        }
        let dotDot = 0;
        while ((dotDot = parts.indexOf("..", dotDot + 1)) !== -1) {
            const previous = parts[dotDot - 1];
            if (
                previous !== undefined &&
                previous !== "" &&
                previous !== "." &&
                previous !== ".." &&
                previous !== GLOBSTAR
            ) {
                isChanged = true;
                const needDot = dotDot === 1 && parts[dotDot + 1] === GLOBSTAR;
                parts.splice(dotDot - 1, 2, ...(needDot ? ["."] : []));
                if (parts.length === 0) parts.push("");
                dotDot -= 2;
            }
        }
    }
    return parts;
};

/**
 * Make a pattern without braces simpler in the same way as {@link compileGlobPattern} does before it matches,
 * so the directory that a pattern starts in can be read from the result: `docs/*\/../**\/*.md` is `docs/**\/*.md`.
 */
export const simplifyGlobPattern = (pattern: string): string => {
    return splitPattern(pattern).join("/");
};

// ---------------------------------------------------------------------------------------------
// A segment as a tree. It is built in the same way as the `AST` of minimatch,
// because where `.` is allowed depends on how minimatch numbers the parts.
// ---------------------------------------------------------------------------------------------

type GroupType = "!" | "?" | "+" | "*" | "@";
const GROUP_TYPES: ReadonlySet<string> = new Set(["!", "?", "+", "*", "@"]);

type Tree = {
    /** null: a sequence of text and groups. Otherwise a group, and `parts` are its alternatives */
    type: GroupType | null;
    parts: (string | Tree)[];
    parent: Tree | null;
    /** The number of parts that the parent had when this was made */
    parentIndex: number;
    /** `!()` */
    isEmptyGroup: boolean;
};

type TreeContext = {
    pattern: string;
    /** The `!(...)` in the order they were made */
    negations: Tree[];
    isFilled: boolean;
    nodeCount: number;
};

const createTree = (type: GroupType | null, parent: Tree | null, context: TreeContext): Tree => {
    context.nodeCount++;
    if (context.nodeCount > MAX_STATES) {
        throw new GlobPatternError("PATTERN_TOO_COMPLEX", "the pattern is too complex", context.pattern);
    }
    const tree: Tree = {
        type,
        parts: [],
        parent,
        parentIndex: parent === null ? 0 : parent.parts.length,
        isEmptyGroup: false,
    };
    if (type === "!" && !context.isFilled) context.negations.push(tree);
    return tree;
};

const pushPart = (tree: Tree, part: string | Tree): void => {
    if (part !== "") tree.parts.push(part);
};

// Which groups are merged into the group around them. A group that is merged does not count for the depth.
const ADOPTION: Record<GroupType, readonly string[]> = {
    "!": ["@"],
    "?": ["?", "@"],
    "@": ["@"],
    "*": ["*", "+", "?", "@"],
    "+": ["+", "@"],
};
const ADOPTION_WITH_EMPTY: Partial<Record<GroupType, readonly string[]>> = {
    "!": ["?"],
    "@": ["?"],
    "+": ["?", "*"],
};
const ADOPTION_ANY: Record<GroupType, readonly string[]> = {
    "!": ["?", "@"],
    "?": ["?", "@"],
    "@": ["?", "@"],
    "*": ["*", "+", "?", "@"],
    "+": ["+", "@", "?", "*"],
};
const USURP: Partial<Record<GroupType, Partial<Record<GroupType, GroupType>>>> = {
    "!": { "!": "@" },
    "?": { "*": "*", "+": "*" },
    "@": { "!": "!", "?": "?", "@": "@", "*": "*", "+": "+" },
    "+": { "?": "*", "*": "*" },
};

/** Read `text` from `position` into `tree`. Returns the position after what was read. */
const parseTree = (
    text: string,
    tree: Tree,
    position: number,
    groupDepth: number,
    realDepth: number,
    context: TreeContext,
): number => {
    if (realDepth > MAX_GROUP_DEPTH) {
        throw new GlobPatternError(
            "GROUPS_TOO_DEEP",
            `(...) is nested deeper than ${MAX_GROUP_DEPTH}`,
            context.pattern,
        );
    }
    let isInClass = false;
    let classStart = -1;
    let isNegatedClass = false;
    let collected = "";
    /** Read a character of a `[...]`. Returns true if the character was a part of it. */
    const readClassCharacter = (character: string, next: number): boolean => {
        if (isInClass) {
            if (next === classStart + 1) {
                if (character === "^" || character === "!") isNegatedClass = true;
            } else if (character === "]" && !(next === classStart + 2 && isNegatedClass)) {
                isInClass = false;
            }
            return true;
        }
        if (character === "[") {
            isInClass = true;
            classStart = next;
            isNegatedClass = false;
            return true;
        }
        return false;
    };
    if (tree.type === null) {
        let index = position;
        while (index < text.length) {
            const character = text.charAt(index++);
            if (readClassCharacter(character, index)) {
                collected += character;
                continue;
            }
            if (GROUP_TYPES.has(character) && text.charAt(index) === "(" && groupDepth <= EXTGLOB_DEPTH) {
                pushPart(tree, collected);
                collected = "";
                const group = createTree(character as GroupType, tree, context);
                index = parseTree(text, group, index, groupDepth + 1, realDepth + 1, context);
                pushPart(tree, group);
                continue;
            }
            collected += character;
        }
        pushPart(tree, collected);
        return index;
    }
    let index = position + 1;
    let alternative = createTree(null, tree, context);
    const alternatives: Tree[] = [];
    while (index < text.length) {
        const character = text.charAt(index++);
        if (readClassCharacter(character, index)) {
            collected += character;
            continue;
        }
        if (GROUP_TYPES.has(character) && text.charAt(index) === "(") {
            const canAdopt = ADOPTION_ANY[tree.type as GroupType].includes(character);
            if (groupDepth <= EXTGLOB_DEPTH || canAdopt) {
                pushPart(alternative, collected);
                collected = "";
                const group = createTree(character as GroupType, alternative, context);
                pushPart(alternative, group);
                index = parseTree(text, group, index, groupDepth + (canAdopt ? 0 : 1), realDepth + 1, context);
                continue;
            }
        }
        if (character === "|") {
            pushPart(alternative, collected);
            collected = "";
            alternatives.push(alternative);
            alternative = createTree(null, tree, context);
            continue;
        }
        if (character === ")") {
            if (collected === "" && tree.parts.length === 0) tree.isEmptyGroup = true;
            pushPart(alternative, collected);
            for (const item of alternatives) pushPart(tree, item);
            pushPart(tree, alternative);
            return index;
        }
        collected += character;
    }
    // Not closed: the rest of the segment is text
    tree.type = null;
    tree.parts = [text.slice(position - 1)];
    return index;
};

const grandchildGroup = (tree: Tree, child: string | Tree | undefined): Tree | null => {
    if (child === undefined || typeof child === "string") return null;
    if (child.type !== null || child.parts.length !== 1 || tree.type === null) return null;
    const grandchild = child.parts[0];
    if (grandchild === undefined || typeof grandchild === "string" || grandchild.type === null) return null;
    return grandchild;
};

const adopt = (tree: Tree, grandchild: Tree, index: number): void => {
    tree.parts.splice(index, 1, ...grandchild.parts);
    for (const part of grandchild.parts) {
        if (typeof part !== "string") part.parent = tree;
    }
};

/** Merge a group that is the only content of an alternative into the group around it, as minimatch does */
const flattenTree = (tree: Tree, context: TreeContext): void => {
    if (tree.type === null) {
        for (const part of tree.parts) {
            if (typeof part !== "string") flattenTree(part, context);
        }
        return;
    }
    let iterations = 0;
    let isDone = false;
    do {
        isDone = true;
        for (let index = 0; index < tree.parts.length; index++) {
            const child = tree.parts[index];
            if (child === undefined || typeof child === "string") continue;
            flattenTree(child, context);
            const grandchild = grandchildGroup(tree, child);
            if (grandchild === null) continue;
            const type = tree.type as GroupType;
            const grandchildType = grandchild.type as GroupType;
            if (ADOPTION[type].includes(grandchildType)) {
                isDone = false;
                adopt(tree, grandchild, index);
            } else if (ADOPTION_WITH_EMPTY[type]?.includes(grandchildType)) {
                isDone = false;
                const blank = createTree(null, grandchild, context);
                blank.parts.push("");
                grandchild.parts.push(blank);
                adopt(tree, grandchild, index);
            } else if (tree.parts.length === 1 && USURP[type]?.[grandchildType] !== undefined) {
                tree.parts = grandchild.parts;
                for (const part of tree.parts) {
                    if (typeof part !== "string") part.parent = tree;
                }
                tree.type = USURP[type][grandchildType] as GroupType;
                tree.isEmptyGroup = false;
            }
        }
    } while (!isDone && ++iterations < 10);
};

const cloneTree = (tree: Tree, parent: Tree, context: TreeContext): Tree => {
    const copy = createTree(tree.type, parent, context);
    for (const part of tree.parts) copyInto(copy, part, context);
    return copy;
};

const copyInto = (tree: Tree, part: string | Tree, context: TreeContext): void => {
    pushPart(tree, typeof part === "string" ? part : cloneTree(part, tree, context));
};

/**
 * `!(a)` must know what follows it: `!(a)b` does not match `ab`, so `a` followed by `b` is what must not match.
 * Copy what follows each `!(...)` in the segment into its alternatives.
 */
const fillNegations = (context: TreeContext): void => {
    context.isFilled = true;
    let negation: Tree | undefined;
    while ((negation = context.negations.pop()) !== undefined) {
        if (negation.type !== "!") continue;
        let current: Tree = negation;
        let parent = current.parent;
        while (parent !== null) {
            for (let index = current.parentIndex + 1; parent.type === null && index < parent.parts.length; index++) {
                for (const alternative of negation.parts) {
                    if (typeof alternative === "string") continue;
                    copyInto(alternative, parent.parts[index] as string | Tree, context);
                }
            }
            current = parent;
            parent = current.parent;
        }
    }
};

/** Whether `tree` is at the start of the segment. A name that starts with `.` is checked there. */
const isStart = (tree: Tree): boolean => {
    const parent = tree.parent;
    if (parent === null) return true;
    if (!isStart(parent)) return false;
    if (tree.parentIndex === 0) return true;
    for (let index = 0; index < tree.parentIndex; index++) {
        const part = parent.parts[index];
        if (part === undefined || typeof part === "string" || part.type !== "!") return false;
    }
    return true;
};

/** Whether `tree` is at the end of the segment */
const isEnd = (tree: Tree): boolean => {
    const parent = tree.parent;
    if (parent === null) return true;
    if (parent.type === "!") return true;
    if (!isEnd(parent)) return false;
    if (tree.type === null) return true;
    return tree.parentIndex === parent.parts.length - 1;
};

// ---------------------------------------------------------------------------------------------
// A segment as an expression
// ---------------------------------------------------------------------------------------------

type Expression =
    | { kind: "char"; code: number }
    /** One character other than `/` */
    | { kind: "any" }
    | { kind: "class"; test: (code: number) => boolean }
    | { kind: "never" }
    | { kind: "sequence"; items: Expression[] }
    | { kind: "alternatives"; items: Expression[] }
    | { kind: "repeat"; item: Expression; min: 0 | 1; isMany: boolean }
    /** The next character is not `.` */
    | { kind: "notDot" }
    /** The next character is `/` or the end of the path */
    | { kind: "segmentEnd" }
    /** `item` does not match from here */
    | { kind: "not"; item: Expression };

const EMPTY: Expression = { kind: "sequence", items: [] };
const ANY: Expression = { kind: "any" };
const NOT_DOT: Expression = { kind: "notDot" };

const isEmptyExpression = (expression: Expression): boolean =>
    expression.kind === "sequence" && expression.items.length === 0;

const unicodeTest = (source: string): ((code: number) => boolean) => {
    const regexp = new RegExp(`^[${source}]$`, "u");
    return (code) => regexp.test(String.fromCharCode(code));
};

// The named classes of minimatch. The third value is true if the class is all characters but the listed ones.
const POSIX_CLASSES: Record<string, [test: (code: number) => boolean, isNegative: boolean]> = {
    "[:alnum:]": [unicodeTest("\\p{L}\\p{Nl}\\p{Nd}"), false],
    "[:alpha:]": [unicodeTest("\\p{L}\\p{Nl}"), false],
    "[:ascii:]": [(code) => code <= 0x7f, false],
    "[:blank:]": [unicodeTest("\\p{Zs}\\t"), false],
    "[:cntrl:]": [unicodeTest("\\p{Cc}"), false],
    "[:digit:]": [unicodeTest("\\p{Nd}"), false],
    "[:graph:]": [unicodeTest("\\p{Z}\\p{C}"), true],
    "[:lower:]": [unicodeTest("\\p{Ll}"), false],
    "[:print:]": [unicodeTest("\\p{C}"), false],
    "[:punct:]": [unicodeTest("\\p{P}"), false],
    "[:space:]": [unicodeTest("\\p{Z}\\t\\r\\n\\v\\f"), false],
    "[:upper:]": [unicodeTest("\\p{Lu}"), false],
    "[:word:]": [unicodeTest("\\p{L}\\p{Nl}\\p{Nd}\\p{Pc}"), false],
    "[:xdigit:]": [
        (code) => (code >= 48 && code <= 57) || (code >= 65 && code <= 70) || (code >= 97 && code <= 102),
        false,
    ],
};
const POSIX_CLASS_NAMES = Object.keys(POSIX_CLASSES);

type ParsedClass = {
    expression: Expression;
    /** The number of characters read. 0: the `[` is not the start of a class */
    consumed: number;
    /** Whether the regular expression of minimatch for it starts with `[` */
    startsWithBracket: boolean;
};

/**
 * The places of a text from where the scan of a class reaches the end of the text without a `]` that closes it.
 * A scan that comes to such a place stops, so many `[` that are not closed do not each scan the rest of the text.
 */
type UnclosedPlaces = { marks: Uint8Array | null };

/** Read `[...]` at `position`, as `parseClass` of minimatch does */
const parseClass = (text: string, position: number, unclosed: UnclosedPlaces): ParsedClass => {
    const ranges: [from: number, to: number][] = [];
    const positives: ((code: number) => boolean)[] = [];
    const negatives: ((code: number) => boolean)[] = [];
    const rest = text.length - position;
    let index = position + 1;
    let hasStarted = false;
    let isNegated = false;
    let endPosition = position;
    let rangeStart = -1;
    let memberCount = 0;
    let singleMember = -1;
    // Without a `]` after the first character, the class is not closed
    if (text.indexOf("]", position + 2) === -1) return { expression: EMPTY, consumed: 0, startsWithBracket: false };
    const visited: number[] = [];
    scan: while (index < text.length) {
        if (hasStarted) {
            // What follows depends only on the place and on whether a range is open
            const place = index * 2 + (rangeStart === -1 ? 0 : 1);
            if (unclosed.marks !== null && unclosed.marks[place] === 1) {
                endPosition = -1;
                break;
            }
            visited.push(place);
        }
        const code = text.charCodeAt(index);
        const character = text.charAt(index);
        if ((character === "!" || character === "^") && index === position + 1) {
            isNegated = true;
            index++;
            continue;
        }
        if (character === "]" && hasStarted) {
            endPosition = index + 1;
            break;
        }
        hasStarted = true;
        if (character === "[" && text.charCodeAt(index + 1) === 58) {
            for (const name of POSIX_CLASS_NAMES) {
                if (!text.startsWith(name, index)) continue;
                if (rangeStart !== -1) {
                    return { expression: { kind: "never" }, consumed: rest, startsWithBracket: false };
                }
                index += name.length;
                const [test, isNegative] = POSIX_CLASSES[name] as [(code: number) => boolean, boolean];
                (isNegative ? negatives : positives).push(test);
                continue scan;
            }
        }
        if (rangeStart !== -1) {
            if (code >= rangeStart) {
                ranges.push([rangeStart, code]);
                memberCount += code === rangeStart ? 1 : 2;
                singleMember = code;
            }
            rangeStart = -1;
            index++;
            continue;
        }
        if (text.startsWith("-]", index + 1)) {
            ranges.push([code, code], [45, 45]);
            memberCount += 2;
            index += 2;
            continue;
        }
        if (text.startsWith("-", index + 1)) {
            rangeStart = code;
            index += 2;
            continue;
        }
        ranges.push([code, code]);
        memberCount++;
        singleMember = code;
        index++;
    }
    if (endPosition < index) {
        unclosed.marks ??= new Uint8Array(text.length * 2 + 2);
        for (const place of visited) unclosed.marks[place] = 1;
        return { expression: EMPTY, consumed: 0, startsWithBracket: false };
    }
    const consumed = endPosition - position;
    const hasRanges = ranges.length > 0 || positives.length > 0;
    if (!hasRanges && negatives.length === 0) {
        return { expression: { kind: "never" }, consumed: rest, startsWithBracket: false };
    }
    // `[a]` is the character `a`. Line ends are not, because `.` of a regular expression does not match them.
    if (
        negatives.length === 0 &&
        positives.length === 0 &&
        ranges.length === 1 &&
        memberCount === 1 &&
        !isNegated &&
        singleMember !== 10 &&
        singleMember !== 13 &&
        singleMember !== 0x2028 &&
        singleMember !== 0x2029
    ) {
        return { expression: { kind: "char", code: singleMember }, consumed, startsWithBracket: false };
    }
    const inRanges = (code: number): boolean => {
        for (const range of ranges) {
            if (code >= range[0] && code <= range[1]) return true;
        }
        for (const test of positives) {
            if (test(code)) return true;
        }
        return false;
    };
    const inNegatives = (code: number): boolean => {
        for (const test of negatives) {
            if (test(code)) return true;
        }
        return false;
    };
    let test: (code: number) => boolean;
    if (hasRanges && negatives.length > 0) {
        test = isNegated
            ? (code) => !inRanges(code) || inNegatives(code)
            : (code) => inRanges(code) || !inNegatives(code);
    } else if (hasRanges) {
        test = isNegated ? (code) => !inRanges(code) : inRanges;
    } else {
        test = isNegated ? inNegatives : (code) => !inNegatives(code);
    }
    return {
        expression: { kind: "class", test: (code) => code !== SLASH && test(code) },
        consumed,
        startsWithBracket: !(hasRanges && negatives.length > 0),
    };
};

const ALL_STARS_RE = /^\*+$/;

/**
 * The expression of text without groups: `*`, `?`, `[...]` and other characters.
 * `startsWithMagic` is true if the text starts with `*`, `?` or a class: a name that starts with `.` does not match it.
 */
const textToExpression = (text: string, isNotEmpty: boolean): { items: Expression[]; startsWithMagic: boolean } => {
    const items: Expression[] = [];
    let startsWithMagic = false;
    let isInStars = false;
    const unclosed: UnclosedPlaces = { marks: null };
    for (let index = 0; index < text.length; index++) {
        const character = text.charAt(index);
        if (character === "*") {
            if (isInStars) continue;
            isInStars = true;
            if (index === 0) startsWithMagic = true;
            items.push({ kind: "repeat", item: ANY, min: isNotEmpty && ALL_STARS_RE.test(text) ? 1 : 0, isMany: true });
            continue;
        }
        isInStars = false;
        if (character === "[") {
            const parsed = parseClass(text, index, unclosed);
            if (parsed.consumed > 0) {
                if (index === 0) startsWithMagic = parsed.startsWithBracket;
                items.push(parsed.expression);
                index += parsed.consumed - 1;
                continue;
            }
        }
        if (character === "?") {
            if (index === 0) startsWithMagic = true;
            items.push(ANY);
            continue;
        }
        items.push({ kind: "char", code: text.charCodeAt(index) });
    }
    return { items, startsWithMagic };
};

type ExpressionContext = {
    pattern: string;
    dot: boolean;
    /** The number of `!(...)` in the segment */
    negationCount: number;
    /** Set when a check for `.` at the start was added */
    hasDotCheck: boolean;
};

const treeText = (tree: Tree): string =>
    tree.type === null
        ? tree.parts.map((part) => (typeof part === "string" ? part : treeText(part))).join("")
        : `${tree.type}(${tree.parts.map((part) => (typeof part === "string" ? part : treeText(part))).join("|")})`;

/**
 * Add a group without content that became text, such as `+()` of `!(a)+()`. Only `!(...)` can be before it.
 * minimatch puts this text into its regular expression as it is, so `+`, `*` and `?` repeat the `!(...)`,
 * and `@()` is the character `@`.
 * `!(...)` ends with any characters, so to match it once or more is to match it once.
 */
const pushEmptyGroup = (items: Expression[], type: GroupType): void => {
    if (type === "@") {
        items.push({ kind: "char", code: 64 });
    } else if (type !== "+") {
        items.push({ kind: "repeat", item: items.pop() as Expression, min: 0, isMany: false });
    }
};

const literalExpression = (text: string): Expression => ({
    kind: "sequence",
    items: Array.from({ length: text.length }, (_, index) => ({ kind: "char", code: text.charCodeAt(index) })),
});

/**
 * The expression of a tree, as `toRegExpSource` of minimatch makes its regular expression.
 * `allowDot` is true for the second and later rounds of `*(...)` and `+(...)`, where `.` is not at the start.
 */
const treeToExpression = (tree: Tree, allowDot: boolean | undefined, context: ExpressionContext): Expression => {
    const dot = allowDot ?? context.dot;
    if (tree.type === null) {
        const isNotEmpty = isStart(tree) && isEnd(tree) && tree.parts.every((part) => typeof part === "string");
        const items: Expression[] = [];
        let startsWithMagic = false;
        tree.parts.forEach((part, index) => {
            if (typeof part === "string") {
                const converted = textToExpression(part, isNotEmpty);
                if (index === 0) startsWithMagic = converted.startsWithMagic;
                items.push(...converted.items);
            } else {
                const type = part.type;
                const converted = treeToExpression(part, allowDot, context);
                const isEmptyGroup = type !== null && part.type === null;
                if (isEmptyGroup && (items.length > 0 || (type === "@" && tree.parent !== null))) {
                    pushEmptyGroup(items, type);
                } else {
                    // Also a group without content that is the whole segment, which matches its text
                    items.push(converted);
                }
            }
        });
        const first = tree.parts[0];
        if (
            typeof first === "string" &&
            isStart(tree) &&
            !(tree.parts.length === 1 && (first === "." || first === "..")) &&
            !dot &&
            allowDot !== true &&
            startsWithMagic
        ) {
            context.hasDotCheck = true;
            items.unshift(NOT_DOT);
        }
        if (tree.parent?.type === "!") items.push({ kind: "segmentEnd" });
        return { kind: "sequence", items };
    }
    const isWhole = isStart(tree) && isEnd(tree);
    const alternativesOf = (dotAllowed: boolean): Expression[] => {
        const alternatives = tree.parts.map((part) => treeToExpression(part as Tree, dotAllowed, context));
        return isWhole ? alternatives.filter((item) => !isEmptyExpression(item)) : alternatives;
    };
    const toBody = (alternatives: Expression[]): Expression =>
        alternatives.length === 0
            ? EMPTY
            : alternatives.length === 1
              ? (alternatives[0] as Expression)
              : { kind: "alternatives", items: alternatives };
    const hadDotCheck = context.hasDotCheck;
    context.hasDotCheck = false;
    const alternatives = alternativesOf(dot);
    const bodyHasDotCheck = context.hasDotCheck;
    context.hasDotCheck = hadDotCheck || bodyHasDotCheck;
    let body = toBody(alternatives);
    if (
        isWhole &&
        tree.type !== "!" &&
        (alternatives.length === 0 || (alternatives.length === 1 && isEmptyExpression(body)))
    ) {
        // A group without content that is the whole segment is its text, such as `@()`.
        // It stays text when it is converted again for the later rounds of a group around it, as in minimatch.
        const text = treeText(tree);
        tree.type = null;
        tree.parts = [text];
        return literalExpression(text);
    }
    const isRepeated = tree.type === "*" || tree.type === "+";
    let hasDotAllowedRounds = false;
    if (isRepeated && allowDot !== true && !dot && bodyHasDotCheck) {
        // The first round can not start with `.`, the later rounds can
        hasDotAllowedRounds = true;
        const later = toBody(alternativesOf(true));
        body = { kind: "sequence", items: [body, { kind: "repeat", item: later, min: 0, isMany: true }] };
    }
    switch (tree.type) {
        case "!": {
            const isDotChecked = isStart(tree) && !dot;
            if (isDotChecked && (tree.isEmptyGroup || allowDot !== true)) context.hasDotCheck = true;
            if (tree.isEmptyGroup) {
                const some: Expression = { kind: "repeat", item: ANY, min: 1, isMany: true };
                return isDotChecked ? { kind: "sequence", items: [NOT_DOT, some] } : some;
            }
            context.negationCount++;
            if (context.negationCount > MAX_NEGATIONS) {
                throw new GlobPatternError("TOO_MANY_NEGATIONS", "a segment has too many !(...)", context.pattern);
            }
            const items: Expression[] = [{ kind: "not", item: body }];
            if (isDotChecked && allowDot !== true) items.push(NOT_DOT);
            items.push({ kind: "repeat", item: ANY, min: 0, isMany: true });
            return { kind: "sequence", items };
        }
        case "@":
            return body;
        case "?":
            return { kind: "repeat", item: body, min: 0, isMany: false };
        case "+":
            return hasDotAllowedRounds ? body : { kind: "repeat", item: body, min: 1, isMany: true };
        default:
            return hasDotAllowedRounds
                ? { kind: "repeat", item: body, min: 0, isMany: false }
                : { kind: "repeat", item: body, min: 0, isMany: true };
    }
};

/** The expression of one segment of a pattern */
const segmentToExpression = (segment: string, dot: boolean, pattern: string): Expression => {
    const context: TreeContext = { pattern, negations: [], isFilled: false, nodeCount: 0 };
    const root = createTree(null, null, context);
    parseTree(segment, root, 0, 0, 0, context);
    flattenTree(root, context);
    fillNegations(context);
    return treeToExpression(root, undefined, { pattern, dot, negationCount: 0, hasDotCheck: false });
};

// ---------------------------------------------------------------------------------------------
// The automaton
// ---------------------------------------------------------------------------------------------

/** Reads the character in `argument` */
const S_CHAR = 0;
/** Reads one character other than `/` */
const S_ANY = 1;
/** Reads one character that the class `argument` accepts */
const S_CLASS = 2;
/** Goes to `next` and to `next2` without a character */
const S_SPLIT = 3;
/** Goes to `next` if the next character is not `.` */
const S_NOT_DOT = 4;
/** Goes to `next` if the next character is `/` or the path ends */
const S_SEGMENT_END = 5;
/** Goes to `next` if the states from `argument` do not reach the state `next2` from here */
const S_NOT = 6;
/** The pattern, or the content of a `!(...)`, is matched */
const S_MATCH = 7;

type Automaton = {
    pattern: string;
    kinds: number[];
    arguments_: number[];
    next: number[];
    next2: number[];
    classes: ((code: number) => boolean)[];
    hasNot: boolean;
};

const addState = (automaton: Automaton, kind: number, argument = 0, next = -1, next2 = -1): number => {
    if (automaton.kinds.length >= MAX_STATES) {
        throw new GlobPatternError("PATTERN_TOO_COMPLEX", "the pattern is too complex", automaton.pattern);
    }
    automaton.kinds.push(kind);
    automaton.arguments_.push(argument);
    automaton.next.push(next);
    automaton.next2.push(next2);
    return automaton.kinds.length - 1;
};

/** Add the states of `expression`, which go to `next` after it. Returns the first state. */
const compileExpression = (automaton: Automaton, expression: Expression, next: number): number => {
    switch (expression.kind) {
        case "char":
            return addState(automaton, S_CHAR, expression.code, next);
        case "any":
            return addState(automaton, S_ANY, 0, next);
        case "class":
            automaton.classes.push(expression.test);
            return addState(automaton, S_CLASS, automaton.classes.length - 1, next);
        case "never":
            // A class that accepts no character
            automaton.classes.push(() => false);
            return addState(automaton, S_CLASS, automaton.classes.length - 1, next);
        case "sequence": {
            let current = next;
            for (let index = expression.items.length - 1; index >= 0; index--) {
                current = compileExpression(automaton, expression.items[index] as Expression, current);
            }
            return current;
        }
        case "alternatives": {
            let current = -1;
            for (let index = expression.items.length - 1; index >= 0; index--) {
                const start = compileExpression(automaton, expression.items[index] as Expression, next);
                current = current === -1 ? start : addState(automaton, S_SPLIT, 0, start, current);
            }
            return current;
        }
        case "repeat": {
            if (!expression.isMany) {
                const start = compileExpression(automaton, expression.item, next);
                return addState(automaton, S_SPLIT, 0, start, next);
            }
            const loop = addState(automaton, S_SPLIT, 0, -1, next);
            const start = compileExpression(automaton, expression.item, loop);
            automaton.next[loop] = start;
            return expression.min === 1 ? start : loop;
        }
        case "notDot":
            return addState(automaton, S_NOT_DOT, 0, next);
        case "segmentEnd":
            return addState(automaton, S_SEGMENT_END, 0, next);
        case "not": {
            automaton.hasNot = true;
            const match = addState(automaton, S_MATCH);
            const start = compileExpression(automaton, expression.item, match);
            return addState(automaton, S_NOT, start, next, match);
        }
    }
};

/** Add the states of the segments `parts` of a pattern, which go to `match` after them. Returns the first state. */
const compileParts = (automaton: Automaton, parts: readonly string[], dot: boolean, match: number): number => {
    /** A whole segment that `**` can pass */
    const anySegment = (next: number): number => {
        const loop = addState(automaton, S_SPLIT, 0, -1, next);
        const more = addState(automaton, S_ANY, 0, loop);
        automaton.next[loop] = more;
        const first = addState(automaton, S_ANY, 0, loop);
        return dot ? first : addState(automaton, S_NOT_DOT, 0, first);
    };
    let current = match;
    for (let index = parts.length - 1; index >= 0; index--) {
        const part = parts[index] as string;
        const isLast = index === parts.length - 1;
        if (part === GLOBSTAR) {
            if (isLast) {
                // One or more segments: SEGMENT ( "/" SEGMENT )*
                const loop = addState(automaton, S_SPLIT, 0, -1, current);
                const segment = anySegment(loop);
                automaton.next[loop] = addState(automaton, S_CHAR, SLASH, segment);
                current = segment;
            } else {
                // Zero or more segments: ( SEGMENT "/" )*
                const loop = addState(automaton, S_SPLIT, 0, -1, current);
                const slash = addState(automaton, S_CHAR, SLASH, loop);
                automaton.next[loop] = anySegment(slash);
                current = loop;
            }
            continue;
        }
        const next = isLast ? current : addState(automaton, S_CHAR, SLASH, current);
        current = compileExpression(automaton, segmentToExpression(part, dot, automaton.pattern), next);
    }
    return current;
};

/** What is needed to test the content of one `!(...)`, an S_NOT state, from the end of a segment to its start */
type NotProgram = {
    /** The states of the content. A `!(...)` in it is one state: its own content is another program. */
    states: number[];
    /** For each state of `states`: its place in `states` of the state after it, or -1 */
    nextIndex: Int32Array;
    /** For each state of `states`: the places of the states that go to it without a character */
    previous: number[][];
    /** The places of the states that read a character */
    readers: number[];
    /** The S_NOT states in the content */
    innerNots: number[];
    /** The place of the state that ends the content. The content starts at place 0. */
    matchIndex: number;
};

const createNotProgram = (automaton: Automaton, notState: number): NotProgram => {
    const { kinds, arguments_, next, next2 } = automaton;
    const states: number[] = [];
    const indexOf = new Map<number, number>();
    const stack = [arguments_[notState] as number];
    while (stack.length > 0) {
        const s = stack.pop() as number;
        if (s < 0 || indexOf.has(s)) continue;
        indexOf.set(s, states.length);
        states.push(s);
        if (kinds[s] === S_MATCH) continue;
        stack.push(next[s] as number);
        if (kinds[s] === S_SPLIT) stack.push(next2[s] as number);
    }
    const nextIndex = new Int32Array(states.length).fill(-1);
    const previous: number[][] = states.map(() => []);
    const readers: number[] = [];
    const innerNots: number[] = [];
    states.forEach((s, index) => {
        const kind = kinds[s];
        if (kind === S_MATCH) return;
        const target = indexOf.get(next[s] as number) ?? -1;
        nextIndex[index] = target;
        if (kind === S_CHAR || kind === S_ANY || kind === S_CLASS) {
            if (target !== -1) readers.push(index);
            return;
        }
        if (kind === S_NOT) innerNots.push(s);
        if (target !== -1) (previous[target] as number[]).push(index);
        if (kind === S_SPLIT) {
            const target2 = indexOf.get(next2[s] as number) ?? -1;
            if (target2 !== -1) (previous[target2] as number[]).push(index);
        }
    });
    return {
        states,
        nextIndex,
        previous,
        readers,
        innerNots,
        matchIndex: indexOf.get(next2[notState] as number) ?? -1,
    };
};

/**
 * Make a function that runs the automaton on a whole path, with all the states that can be active at once.
 * The memory that a run needs is made once and used again for each path.
 */
const createRunner = (automaton: Automaton, start: number, match: number): ((text: string) => boolean) => {
    const { kinds, arguments_, next, next2, classes } = automaton;
    const stateCount = kinds.length;
    // A state is in the list that is being made if its mark is `mark`
    const addedAt = new Int32Array(stateCount);
    let mark = 0;
    let current = new Int32Array(stateCount);
    let following = new Int32Array(stateCount);
    let followingLength = 0;
    const stack: number[] = [];
    let text = "";
    let length = 0;
    let isMatched = false;
    // The segment of the path that the tables of `!(...)` were made for
    let segmentStart = 0;
    let segmentEnd = -1;

    type NotMemory = {
        program: NotProgram;
        reaches: Uint8Array;
        reachesAfter: Uint8Array;
        /** Whether the content matches from each position of the segment. It is made longer when needed. */
        table: Uint8Array;
        /** The start of the segment that `table` is for, or -1 */
        tableFor: number;
    };
    const notMemories = new Map<number, NotMemory>();
    const work: number[] = [];

    /**
     * Whether the content of the `!(...)` of `notState` matches from each position of the current segment.
     * It is computed from the end of the segment to its start, for all positions in one pass,
     * so the time is (states of the content) x (length of the segment), not the square of the length.
     */
    const notTable = (notState: number): Uint8Array => {
        let memory = notMemories.get(notState);
        if (memory === undefined) {
            const program = createNotProgram(automaton, notState);
            memory = {
                program,
                reaches: new Uint8Array(program.states.length),
                reachesAfter: new Uint8Array(program.states.length),
                table: new Uint8Array(64),
                tableFor: -1,
            };
            notMemories.set(notState, memory);
        }
        if (memory.tableFor === segmentStart) return memory.table;
        const from = segmentStart;
        const to = segmentEnd;
        if (memory.table.length < to - from + 1) memory.table = new Uint8Array((to - from + 1) * 2);
        const { states, nextIndex, previous, readers, matchIndex } = memory.program;
        const table = memory.table;
        let reaches = memory.reaches;
        let reachesAfter = memory.reachesAfter;
        // A `!(...)` in the content is needed for the same segment: make it first
        for (const inner of memory.program.innerNots) notTable(inner);
        for (let position = to; position >= from; position--) {
            const code = position < to ? text.charCodeAt(position) : -1;
            reaches.fill(0);
            if (matchIndex !== -1) {
                reaches[matchIndex] = 1;
                work.push(matchIndex);
            }
            if (position < to) {
                for (const index of readers) {
                    if (reachesAfter[nextIndex[index] as number] === 0) continue;
                    const s = states[index] as number;
                    const kind = kinds[s];
                    const isAccepted =
                        kind === S_CHAR
                            ? code === arguments_[s]
                            : kind === S_ANY
                              ? true
                              : (classes[arguments_[s] as number] as (code: number) => boolean)(code);
                    if (isAccepted) {
                        reaches[index] = 1;
                        work.push(index);
                    }
                }
            }
            while (work.length > 0) {
                const target = work.pop() as number;
                for (const index of previous[target] as number[]) {
                    if (reaches[index] === 1) continue;
                    const s = states[index] as number;
                    const kind = kinds[s];
                    const isPassed =
                        kind === S_SPLIT
                            ? true
                            : kind === S_NOT_DOT
                              ? code !== DOT
                              : kind === S_SEGMENT_END
                                ? position === to
                                : (notMemories.get(s) as NotMemory).table[position - from] === 0;
                    if (isPassed) {
                        reaches[index] = 1;
                        work.push(index);
                    }
                }
            }
            table[position - from] = reaches[0] as number;
            const swap = reachesAfter;
            reachesAfter = reaches;
            reaches = swap;
        }
        memory.tableFor = from;
        return table;
    };

    const addClosure = (first: number, position: number): void => {
        const code = position < length ? text.charCodeAt(position) : -1;
        stack.push(first);
        while (stack.length > 0) {
            const s = stack.pop() as number;
            if (s < 0 || addedAt[s] === mark) continue;
            addedAt[s] = mark;
            switch (kinds[s]) {
                case S_SPLIT:
                    stack.push(next2[s] as number, next[s] as number);
                    break;
                case S_NOT_DOT:
                    if (code !== DOT) stack.push(next[s] as number);
                    break;
                case S_SEGMENT_END:
                    if (code === -1 || code === SLASH) stack.push(next[s] as number);
                    break;
                case S_NOT: {
                    if (segmentEnd < position) {
                        segmentStart = text.lastIndexOf("/", position - 1) + 1;
                        segmentEnd = text.indexOf("/", position);
                        if (segmentEnd === -1) segmentEnd = length;
                    }
                    if (notTable(s)[position - segmentStart] === 0) stack.push(next[s] as number);
                    break;
                }
                case S_MATCH:
                    if (s === match && position === length) isMatched = true;
                    break;
                default:
                    following[followingLength++] = s;
            }
        }
    };

    return (path) => {
        text = path;
        length = path.length;
        isMatched = false;
        segmentStart = 0;
        segmentEnd = -1;
        for (const memory of notMemories.values()) memory.tableFor = -1;
        if (mark > 2_000_000_000) {
            addedAt.fill(0);
            mark = 0;
        }
        mark++;
        followingLength = 0;
        addClosure(start, 0);
        for (let position = 0; position < length; position++) {
            const currentLength = followingLength;
            if (currentLength === 0) return false;
            const swap = current;
            current = following;
            following = swap;
            followingLength = 0;
            mark++;
            const code = path.charCodeAt(position);
            for (let index = 0; index < currentLength; index++) {
                const s = current[index] as number;
                const kind = kinds[s];
                const isAccepted =
                    kind === S_CHAR
                        ? code === arguments_[s]
                        : kind === S_ANY
                          ? code !== SLASH
                          : (classes[arguments_[s] as number] as (code: number) => boolean)(code);
                if (isAccepted) addClosure(next[s] as number, position + 1);
            }
        }
        return isMatched;
    };
};

/** Whether the content of a `!(...)` has a `!(...)` */
const hasNestedNot = (automaton: Automaton): boolean =>
    automaton.kinds.some((kind, state) => kind === S_NOT && createNotProgram(automaton, state).innerNots.length > 0);

/** The largest number of states of the deterministic automaton. A pattern that needs more is run by {@link run}. */
const MAX_DFA_STATES = 2000;
/** The largest number of ways to reach states with different `!(...)` passed, for one state of the deterministic automaton */
const MAX_DFA_WAYS = 1000;
/** The largest amount of work to build the table of a pattern with `!(...)`. A pattern that needs more is run without the table. */
const MAX_DFA_WORK = 1_000_000;

/**
 * A part of a state of the deterministic automaton: states of the pattern that are active together,
 * and the states of the contents of the `!(...)` that they passed in the current segment.
 * The part is alive while none of `pending` reaches the end of its content.
 */
type DfaGroup = {
    /** States of the pattern, in order */
    states: number[];
    /** States of the contents of `!(...)`, in order */
    pending: number[];
};

/**
 * A deterministic automaton that is built while paths are tested (a lazy DFA).
 * A state of it is a set of the states of the automaton that can be active at the same time,
 * so a test reads each character of a path once, with one lookup in a table.
 * Characters that all states treat in the same way have the same number (an alphabet class).
 *
 * A `!(...)` is a condition on the rest of the segment: its content must not match from here.
 * The states that passed it carry the states of its content, which are advanced with the same characters,
 * and they are dropped when the content matches. A `!(...)` inside the content of a `!(...)` is not
 * run this way (see {@link hasNestedNot}).
 */
const createLazyDfa = (automaton: Automaton, start: number, match: number): GlobStepper => {
    const { kinds, arguments_, next, next2, classes } = automaton;
    const readers: number[] = [];
    for (let s = 0; s < kinds.length; s++) {
        const kind = kinds[s];
        if (kind === S_CHAR || kind === S_ANY || kind === S_CLASS) readers.push(s);
    }
    const readerIndex = new Int32Array(kinds.length).fill(-1);
    readers.forEach((s, index) => {
        readerIndex[s] = index;
    });
    const accepts = (s: number, code: number): boolean => {
        const kind = kinds[s];
        return kind === S_CHAR
            ? code === arguments_[s]
            : kind === S_ANY
              ? code !== SLASH
              : (classes[arguments_[s] as number] as (code: number) => boolean)(code);
    };
    // The alphabet class of a character: the readers that accept it, and whether it is `.` or `/`
    const classBySignature = new Map<string, number>();
    const signatures: Uint8Array[] = [];
    const classCodes: number[] = [];
    const classOf = (code: number): number => {
        const signature = new Uint8Array(readers.length);
        let key = code === DOT ? "." : code === SLASH ? "/" : "";
        for (let index = 0; index < readers.length; index++) {
            const isAccepted = accepts(readers[index] as number, code);
            signature[index] = isAccepted ? 1 : 0;
            key += isAccepted ? "1" : "0";
        }
        let classId = classBySignature.get(key);
        if (classId === undefined) {
            classId = signatures.length;
            classBySignature.set(key, classId);
            signatures.push(signature);
            classCodes.push(code);
        }
        return classId;
    };
    const asciiClasses = new Int32Array(128);
    for (let code = 0; code < 128; code++) asciiClasses[code] = classOf(code);
    const otherClasses = new Map<number, number>();

    // A state of the deterministic automaton is the states that are reached after a character,
    // before the checks of the next character (S_NOT_DOT, S_SEGMENT_END, S_NOT) are made.
    const dfaStates: DfaGroup[][] = [];
    const dfaByKey = new Map<string, number>();
    /** Whether the pattern is matched if the path ends in the state. -1 is not computed yet. */
    const dfaIsMatch: number[] = [];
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
    /** The states after `starts` without a character and without a check of the next character, in order */
    const closureOf = (starts: readonly number[]): number[] => {
        closureId++;
        const found: number[] = [];
        for (const first of starts) {
            stack.push(first);
            while (stack.length > 0) {
                const s = stack.pop() as number;
                if (s < 0 || addedAt[s] === closureId) continue;
                addedAt[s] = closureId;
                if (kinds[s] === S_SPLIT) stack.push(next2[s] as number, next[s] as number);
                else found.push(s);
            }
        }
        return found.sort((x, y) => x - y);
    };
    /** The state of the deterministic automaton for the states `starts`, each with the states of the contents of `!(...)` */
    const stateOf = (starts: readonly { state: number; pending: readonly number[] }[]): number => {
        const startsByPending = new Map<string, { states: number[]; pending: number[] }>();
        for (const { state, pending } of starts) {
            const closed = closureOf(pending);
            const key = closed.join(",");
            const group = startsByPending.get(key);
            if (group === undefined) startsByPending.set(key, { states: [state], pending: closed });
            else group.states.push(state);
        }
        const keys = [...startsByPending.keys()].sort();
        const groups: DfaGroup[] = [];
        let key = "";
        for (const pendingKey of keys) {
            const group = startsByPending.get(pendingKey) as { states: number[]; pending: number[] };
            const states = closureOf(group.states);
            if (states.length === 0) continue;
            groups.push({ states, pending: group.pending });
            key += `${states.join(",")}:${pendingKey};`;
        }
        let id = dfaByKey.get(key);
        if (id === undefined) {
            id = dfaStates.length;
            dfaByKey.set(key, id);
            dfaStates.push(groups);
            dfaIsMatch.push(-1);
            resize(dfaStates.length, signatures.length);
        }
        return id;
    };
    /**
     * The states of contents of `!(...)` that read a character when the next character is `code` (-1: the end),
     * or null if a content is matched.
     */
    const resolvePending = (pending: readonly number[], code: number): number[] | null => {
        closureId++;
        const found: number[] = [];
        for (const first of pending) {
            stack.push(first);
            while (stack.length > 0) {
                const s = stack.pop() as number;
                if (s < 0 || addedAt[s] === closureId) continue;
                addedAt[s] = closureId;
                switch (kinds[s]) {
                    case S_SPLIT:
                        stack.push(next2[s] as number, next[s] as number);
                        break;
                    case S_NOT_DOT:
                        if (code !== DOT) stack.push(next[s] as number);
                        break;
                    case S_SEGMENT_END:
                        if (code === -1 || code === SLASH) stack.push(next[s] as number);
                        break;
                    case S_MATCH:
                        stack.length = 0;
                        return null;
                    default:
                        found.push(s);
                }
            }
        }
        return found;
    };
    type Resolved = {
        /** A state of the pattern that reads a character, with the states of contents of `!(...)` that read one */
        readers: { state: number; pending: number[] }[];
        isMatch: boolean;
    };
    /** The work that was done to build the table, which is limited by {@link MAX_DFA_WORK} */
    let tableWork = 0;
    /**
     * The readers of a state, and whether it matches, when the next character is `code` (-1: the end).
     * Returns null when there are too many ways to pass the `!(...)` of the pattern, or the table took too much work:
     * a repeated group of `!(...)`, such as `+(!(a)|!(b)|!(c))`, can be passed with any subset of them.
     * The pattern is then run without the table.
     */
    const resolve = (state: number, code: number): Resolved | null => {
        const readersFound: Resolved["readers"] = [];
        let isMatch = false;
        for (const group of dfaStates[state] as DfaGroup[]) {
            // The states that are reached, each with the contents of the `!(...)` that were passed on the way
            const reached = new Map<string, { state: number; added: number[] }>();
            const work: { state: number; added: number[] }[] = group.states.map((s) => ({ state: s, added: [] }));
            while (work.length > 0) {
                const item = work.pop() as { state: number; added: number[] };
                const s = item.state;
                if (s < 0) continue;
                const key = `${s}|${item.added.join(",")}`;
                if (reached.has(key)) continue;
                if (reached.size >= MAX_DFA_WAYS || ++tableWork > MAX_DFA_WORK) return null;
                reached.set(key, item);
                switch (kinds[s]) {
                    case S_SPLIT:
                        work.push({ state: next2[s] as number, added: item.added });
                        work.push({ state: next[s] as number, added: item.added });
                        break;
                    case S_NOT_DOT:
                        if (code !== DOT) work.push({ state: next[s] as number, added: item.added });
                        break;
                    case S_SEGMENT_END:
                        if (code === -1 || code === SLASH) work.push({ state: next[s] as number, added: item.added });
                        break;
                    case S_NOT: {
                        const content = arguments_[s] as number;
                        const added = item.added.includes(content)
                            ? item.added
                            : [...item.added, content].sort((x, y) => x - y);
                        work.push({ state: next[s] as number, added });
                        break;
                    }
                    default:
                }
            }
            const pendingByKey = new Map<string, number[] | null>();
            for (const [key, item] of reached) {
                const kind = kinds[item.state];
                if (kind === S_SPLIT || kind === S_NOT_DOT || kind === S_SEGMENT_END || kind === S_NOT) continue;
                if (kind === S_MATCH && item.state !== match) continue;
                const addedKey = key.slice(key.indexOf("|") + 1);
                let pending = pendingByKey.get(addedKey);
                if (pending === undefined) {
                    tableWork += group.pending.length + item.added.length;
                    pending = resolvePending([...group.pending, ...item.added], code);
                    pendingByKey.set(addedKey, pending);
                }
                // The content of a `!(...)` is matched: this way is not a match
                if (pending === null) continue;
                if (kind === S_MATCH) isMatch = true;
                else readersFound.push({ state: item.state, pending });
            }
        }
        return { readers: readersFound, isMatch };
    };
    const transition = (state: number, classId: number): number => {
        const signature = signatures[classId] as Uint8Array;
        const code = classCodes[classId] as number;
        const targets: { state: number; pending: number[] }[] = [];
        const resolved = resolve(state, code);
        if (resolved === null) return -1;
        for (const reader of resolved.readers) {
            if (signature[readerIndex[reader.state] as number] !== 1) continue;
            const pending: number[] = [];
            // The content of a `!(...)` is tested in one segment
            if (code !== SLASH) {
                for (const s of reader.pending) {
                    if (signature[readerIndex[s] as number] === 1) pending.push(next[s] as number);
                }
            }
            targets.push({ state: next[reader.state] as number, pending });
        }
        return stateOf(targets);
    };
    const startState = stateOf([{ state: start, pending: [] }]);
    // Set when the table can not be used for the pattern. Then every call returns STEP_UNSUPPORTED.
    let isUnsupported = false;
    const advance = (fromState: number, text: string): number => {
        if (isUnsupported) return STEP_UNSUPPORTED;
        let state = fromState;
        const length = text.length;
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
                if (dfaStates.length >= MAX_DFA_STATES) {
                    isUnsupported = true;
                    return STEP_UNSUPPORTED;
                }
                resize(dfaStates.length, signatures.length);
                nextState = transition(state, classId);
                if (nextState === -1) {
                    isUnsupported = true;
                    return STEP_UNSUPPORTED;
                }
                table[state * width + classId] = nextState;
                currentTable = table;
                currentWidth = width;
            }
            state = nextState;
            // No state is active: no more characters can be read
            if ((dfaStates[state] as DfaGroup[]).length === 0) return STEP_DEAD;
        }
        return state;
    };
    const isMatchAt = (state: number): boolean | undefined => {
        if (isUnsupported) return undefined;
        let isMatch = dfaIsMatch[state] as number;
        if (isMatch === -1) {
            const resolved = resolve(state, -1);
            if (resolved === null) {
                isUnsupported = true;
                return undefined;
            }
            isMatch = resolved.isMatch ? 1 : 0;
            dfaIsMatch[state] = isMatch;
        }
        return isMatch === 1;
    };
    let runner: ((text: string) => boolean) | null = null;
    const test = (text: string): boolean => {
        if (runner === null) {
            const state = advance(startState, text);
            if (state === STEP_DEAD) return false;
            if (state !== STEP_UNSUPPORTED) {
                const isMatch = isMatchAt(state);
                if (isMatch !== undefined) return isMatch;
            }
            runner = createRunner(automaton, start, match);
        }
        return runner(text);
    };
    return { start: startState, advance, isMatch: isMatchAt, test };
};

/** {@link GlobStepper.advance}: no path that starts with the text that was read matches */
export const STEP_DEAD = -1;
/** {@link GlobStepper.advance}: the pattern can not be matched step by step. Test the whole path with {@link GlobStepper.test} */
export const STEP_UNSUPPORTED = -2;

/**
 * A compiled pattern that reads a path in parts: the walker reads the name of each directory once,
 * and then only the name of each file in the directory.
 * A state is a number that stands for the text that was read from `start`.
 */
export type GlobStepper = {
    /** The state before any character is read */
    readonly start: number;
    /**
     * Read `text` from `state` and return the new state,
     * {@link STEP_DEAD} if no path that starts with the text that was read can match,
     * or {@link STEP_UNSUPPORTED} if the pattern can not be read in parts.
     */
    advance(state: number, text: string): number;
    /** Whether the path that was read up to `state` matches. undefined if the pattern can not be read in parts. */
    isMatch(state: number): boolean | undefined;
    /** Test a whole path, as {@link GlobPattern} does */
    test(path: string): boolean;
};

/** Tests a path. The path is relative, its separators are `/`, and it has no `.` or `..` segment. */
export type GlobPattern = (path: string) => boolean;

export type GlobPatternOptions = {
    /**
     * Whether `*`, `?`, `[...]` and `**` match a name that starts with `.`.
     * false is what `path.matchesGlob()` of Node.js does. Default: false
     */
    dot?: boolean;
};

/**
 * Compile a glob pattern into a function that tests a path.
 * Throws {@link GlobPatternError} if the pattern is over a limit.
 */
export const compileGlobPattern = (rawPattern: string, options: GlobPatternOptions = {}): GlobPattern => {
    return compileGlobStepper(rawPattern, options).test;
};

/**
 * Compile a glob pattern into a {@link GlobStepper}.
 * Throws {@link GlobPatternError} if the pattern is over a limit.
 */
export const compileGlobStepper = (rawPattern: string, options: GlobPatternOptions = {}): GlobStepper => {
    const compiled = compileGlob(rawPattern, options);
    if (typeof compiled !== "function") return compiled;
    // A pattern that is run without the table is not read in parts: it is tested with the whole path
    return { start: 0, advance: () => STEP_UNSUPPORTED, isMatch: () => undefined, test: compiled };
};

const compileGlob = (rawPattern: string, options: GlobPatternOptions): GlobStepper | GlobPattern => {
    const dot = options.dot === true;
    if (rawPattern.length > MAX_PATTERN_LENGTH) {
        throw new GlobPatternError(
            "PATTERN_TOO_LONG",
            `the pattern is longer than ${MAX_PATTERN_LENGTH} characters`,
            rawPattern,
        );
    }
    if (rawPattern.includes(LITERAL_OPEN) || rawPattern.includes(LITERAL_CLOSE)) {
        throw new GlobPatternError("CONTROL_CHARACTER", "the pattern has a control character", rawPattern);
    }
    // `\` is a separator, as with `windowsPathsNoEscape` of minimatch
    const pattern = rawPattern.replaceAll("\\", "/");
    if (pattern === "") return (path) => path === "";

    const automaton: Automaton = {
        pattern: rawPattern,
        kinds: [],
        arguments_: [],
        next: [],
        next2: [],
        classes: [],
        hasNot: false,
    };
    const match = addState(automaton, S_MATCH);
    let start = -1;
    const seen = new Set<string>();
    for (const expanded of expandBraces(pattern)) {
        const parts = splitPattern(expanded);
        // An empty segment, `.` and `..` are never in a path that is tested
        if (parts.some((part) => part === "" || part === "." || part === "..")) continue;
        const key = parts.join("/");
        if (seen.has(key)) continue;
        seen.add(key);
        const first = compileParts(automaton, parts, dot, match);
        start = start === -1 ? first : addState(automaton, S_SPLIT, 0, first, start);
    }
    if (start === -1) return () => false;
    if (automaton.hasNot) {
        if (automaton.kinds.length > MAX_STATES_WITH_NEGATION) {
            throw new GlobPatternError("PATTERN_TOO_COMPLEX", "the pattern is too complex", rawPattern);
        }
        if (hasNestedNot(automaton)) return createRunner(automaton, start, match);
    }
    return createLazyDfa(automaton, start, match);
};
