/**
 * Find where keywords appear in a text or in UTF-8 bytes, in a single pass.
 *
 * This is the Aho-Corasick algorithm.
 * Keywords are always matched ASCII case-insensitively: "a-z" and "A-Z" are the same character.
 * Any other character is matched as it is written.
 * A keyword can have a guard: a set of ASCII characters and a least count of them after the keyword.
 * The guard is checked in the scan loop, and a place whose guard is not met is not recorded.
 *
 * The automaton reads UTF-8 bytes, and a character that is not ASCII is two to four of them.
 * For a string, each character is read as its UTF-8 bytes, so a scan of the bytes and a scan of the decoded text
 * find the same keywords.
 *
 * Rules declare keywords, and the core scans the content once for all keywords of all rules
 * instead of running each rule's regular expressions over the whole content.
 * Secret scanners such as gitleaks and TruffleHog use the same keyword pre-filter.
 */
import {
    createGuardTable,
    isGuardMetInBytes,
    isGuardMetInText,
    type KeywordGuard,
    keywordGuardKey,
} from "./keyword-guard.js";
import { lazy } from "./lazy.js";
import { createKeywordPrefilter, findCandidateWords, type KeywordPrefilter } from "./keyword-prefilter.js";
import { toAsciiLowerCase } from "./normalize-keyword.js";

/**
 * The result of a scan. It is not changed after the scan.
 */
export type KeywordHits = {
    /**
     * `found[i] === 1` if `keywords[i]` appears in the input
     */
    readonly found: Readonly<Uint8Array>;
    /**
     * Pairs of [state, index]. `index` is the index of the last code unit or byte of a keyword in the input.
     * `matcher.keywordsOfState(state)` returns the keywords that end at the index.
     * `state` is an id for a set of keywords. It is not always a state of the automaton.
     * Pairs are sorted by the index.
     */
    readonly positions: Readonly<Int32Array>;
    /**
     * The number of the pairs in `positions`
     */
    readonly count: number;
};
export type KeywordMatcher = {
    /**
     * The keywords, lower-cased. `found` of the hits is in this order.
     * A keyword can be in the list more than once, with different guards.
     */
    readonly keywords: readonly string[];
    /**
     * `guards[i]` is the guard of `keywords[i]`, or undefined
     */
    readonly guards: readonly (KeywordGuard | undefined)[];
    /**
     * Return `found[i] === 1` if `keywords[i]` appears in the text.
     */
    match(text: string): Readonly<Uint8Array>;
    /**
     * Find the keywords in the input from the `start` index.
     * The input is a string or UTF-8 bytes. Indexes are UTF-16 code units for a string, and bytes for bytes.
     * It returns a new result for each scan. `count` is 0 if no keyword is found.
     */
    scan(input: string | Uint8Array, start?: number): KeywordHits;
    /**
     * Return the indexes of the keywords that end at the state
     */
    keywordsOfState(state: number): readonly number[];
    /**
     * For each keyword with a guard, the number of the places where the keyword was found
     * and where its guard was met, since the last call. A keyword that was not found is not in the result.
     * It is counted only while the matcher counts. See `setGuardCounting()`.
     * `met` is exact. `found` is exact for a small number of bytes, and then it is estimated from a sample of the inputs.
     */
    takeGuardCounts(): KeywordGuardCount[];
    /**
     * Start or stop counting the places of the keywords with a guard, for the profile.
     * The counts start from 0 when the counting starts. A matcher does not count unless it is asked.
     */
    setGuardCounting(enabled: boolean): void;
};
export type KeywordGuardCount = { keywordIndex: number; found: number; met: number };

const ASCII_SIZE = 128;
const BYTE_SIZE = 256;
const INITIAL_POSITIONS_SIZE = 64;
/**
 * The prefilter is created after a matcher has scanned this number of bytes.
 * Its tables take longer to create than they save for a few small files
 */
const PREFILTER_MIN_BYTES = 8 * 1024 * 1024;
const WORD_SIZE = 4;
const textEncoder = new TextEncoder();
/**
 * The number of the words that the prefilter reads at once
 */
const PREFILTER_CHUNK_WORDS = 4096;
/**
 * If more than one of this number of words in a chunk is a candidate, the automaton reads the rest of the input
 * in order: the part is unusual, such as a list of keywords
 */
const MIN_CHUNK_WORDS_PER_CANDIDATE = 4;
/**
 * If more than one of this number of words in a window is a candidate, the prefilter does not make the scan faster
 * for these keywords and these files. Then the automaton reads `PREFILTER_PAUSE_BYTES` in order,
 * and the prefilter is tried again
 */
const MIN_WINDOW_WORDS_PER_CANDIDATE = 8;
const PREFILTER_WINDOW_WORDS = 256 * 1024;
const PREFILTER_PAUSE_BYTES = 32 * 1024 * 1024;
/**
 * The prefilter drops most places whose guard is not met without looking at them, so they can not be counted.
 * While the matcher counts, one of this number of inputs is read without the prefilter, and stands for all of them
 */
const GUARD_COUNT_SAMPLE_INTERVAL = 32;

/**
 * Read bytes from `start` until the automaton gets to a state with an output, and return the index of that byte.
 * It returns `end` if no byte before `end` does. The offset of the last state is written to `lastOffset[0]`.
 *
 * Almost all of the time of a scan is in this loop, so it is a function of its own that calls nothing:
 * a compiler then keeps the variables of the loop in registers.
 * In the loop of `scanBytes()`, which calls other functions for a hit, `bun compile` wrote the state to the stack
 * for each byte, and the scan took about 1.4 times as long. A JIT makes the same code from both.
 */
const scanToOutput = (
    table: Int32Array,
    classes: Uint8Array,
    bytes: Uint8Array,
    start: number,
    end: number,
    startOffset: number,
    outputStart: number,
    lastOffset: Int32Array,
): number => {
    // The indexes stay numbers: `| 0` makes them negative for an input of 2 GiB or more
    let offset = startOffset | 0;
    let i = start;
    for (; i < end; i++) {
        offset = (table[(offset + (classes[bytes[i] as number] as number)) | 0] as number) | 0;
        if (offset >= outputStart) {
            break;
        }
    }
    lastOffset[0] = offset;
    return i;
};

/**
 * Run the automaton from its first state at `start`, a place where a keyword may start.
 * It stops at a state with an output, and returns the index of that byte.
 * It returns -1 if no keyword that starts before `startLimit` can be found any more.
 */
const scanCandidate = (
    table: Int32Array,
    classes: Uint8Array,
    depths: Uint32Array,
    depthShift: number,
    bytes: Uint8Array,
    start: number,
    startOffset: number,
    startLimit: number,
    outputStart: number,
    lastOffset: Int32Array,
): number => {
    const length = bytes.length;
    let offset = startOffset | 0;
    for (let i = start; i < length; i++) {
        // The characters that match so far start here
        if (i - (depths[offset >> depthShift] as number) >= startLimit) {
            return -1;
        }
        offset = (table[(offset + (classes[bytes[i] as number] as number)) | 0] as number) | 0;
        if (offset >= outputStart) {
            lastOffset[0] = offset;
            return i;
        }
    }
    return -1;
};

type Automaton = {
    /** The class of each byte. 0 means "not used by any keyword" */
    charClass: Uint8Array;
    /** `transitions[state offset + class]` is the next state offset. A state offset is the state x `classCount` */
    transitions: Int32Array;
    /** The indexes of the keywords that end in each state */
    outputs: number[][];
    stateCount: number;
    classCount: number;
    /** The states from this offset complete a keyword */
    firstOutputOffset: number;
    /** `depths[state offset >> depthShift]` is the number of the bytes that match in the state */
    depths: Uint32Array;
    depthShift: number;
};

/**
 * Create the Aho-Corasick automaton of the keywords: the UTF-8 bytes of each keyword, with ASCII letters lower-cased.
 * It is a separate function so that the matcher does not keep the tables that only the creation needs:
 * they are several times larger than the result, and each thread has its own matcher.
 */
const createAutomaton = (trieKeywords: readonly Uint8Array[]): Automaton => {
    // Map each byte to a small character class
    const charClass = new Uint8Array(BYTE_SIZE);
    let classCount = 1;
    let maxStateCount = 1;
    for (const keyword of trieKeywords) {
        maxStateCount += keyword.length;
        for (const byte of keyword) {
            if (charClass[byte] === 0) {
                charClass[byte] = classCount++;
            }
        }
    }
    // keywords are lower-cased, so map upper-case letters to the same class
    for (let code = 0x41; code <= 0x5a; code++) {
        charClass[code] = charClass[code + 0x20] ?? 0;
    }
    // Build the trie: `trie[state * classCount + class]` is the child, or 0 (the root is never a child)
    const trie = new Int32Array(maxStateCount * classCount);
    const trieDepths = new Uint32Array(maxStateCount);
    // Most states have no output, so they share one array
    const noOutput: number[] = [];
    const trieOutputs: number[][] = [noOutput];
    trieKeywords.forEach((keyword, keywordIndex) => {
        let state = 0;
        for (let i = 0; i < keyword.length; i++) {
            const index = state * classCount + (charClass[keyword[i] as number] as number);
            let next = trie[index] as number;
            if (next === 0) {
                next = trieOutputs.length;
                trie[index] = next;
                trieDepths[next] = i + 1;
                trieOutputs.push(noOutput);
            }
            state = next;
        }
        trieOutputs[state] = [...(trieOutputs[state] as number[]), keywordIndex];
    });
    // Fill the empty places of the trie with the transitions of the failure links (breadth-first).
    // The state of a failure link is less deep, so it is already filled
    const stateCount = trieOutputs.length;
    const failure = new Int32Array(stateCount);
    const queue = new Int32Array(stateCount);
    let queueLength = 1;
    for (let head = 0; head < queueLength; head++) {
        const state = queue[head] as number;
        const fail = failure[state] as number;
        const failOutput = trieOutputs[fail] as number[];
        if (state !== 0 && failOutput.length > 0) {
            trieOutputs[state] = (trieOutputs[state] as number[]).concat(failOutput);
        }
        for (let cls = 0; cls < classCount; cls++) {
            const index = state * classCount + cls;
            const next = trie[index] as number;
            const failTransition = state === 0 ? 0 : (trie[fail * classCount + cls] as number);
            if (next === 0) {
                trie[index] = failTransition;
            } else {
                failure[next] = failTransition;
                queue[queueLength++] = next;
            }
        }
    }
    // Renumber the states: the states that complete a keyword go last.
    // The scan loop finds a hit with one comparison, without reading another table.
    const newState = new Int32Array(stateCount);
    const outputs: number[][] = [];
    for (let state = 0; state < stateCount; state++) {
        if ((trieOutputs[state] as number[]).length === 0) {
            newState[state] = outputs.length;
            outputs.push(noOutput);
        }
    }
    const firstOutputOffset = outputs.length * classCount;
    for (let state = 0; state < stateCount; state++) {
        const output = trieOutputs[state] as number[];
        if (output.length > 0) {
            newState[state] = outputs.length;
            outputs.push(output);
        }
    }
    // Pre-multiply states by classCount to save a multiplication per character.
    // The table has one type of array, and the loops add integers:
    // a compiler without a JIT (bun compile) also makes a fast loop from this
    const transitions = new Int32Array(stateCount * classCount);
    // The scan knows only the offset of a state. Offsets are `classCount` apart,
    // so they are still different after a shift that is not more than `classCount`
    const depthShift = 31 - Math.clz32(classCount);
    const depths = new Uint32Array((transitions.length >> depthShift) + 1);
    for (let state = 0; state < stateCount; state++) {
        const offset = (newState[state] as number) * classCount;
        for (let cls = 0; cls < classCount; cls++) {
            transitions[offset + cls] = (newState[trie[state * classCount + cls] as number] as number) * classCount;
        }
        depths[offset >> depthShift] = trieDepths[state] as number;
    }
    return { charClass, transitions, outputs, stateCount, classCount, firstOutputOffset, depths, depthShift };
};

/**
 * Create a matcher for the keywords.
 * Keywords should be normalized by `normalizeKeyword()`.
 * If `guards[i]` is defined, `keywords[i]` is found only where the guard is met.
 */
export const createKeywordMatcher = (
    keywords: readonly string[],
    guards: readonly (KeywordGuard | undefined)[] = [],
    options: {
        countGuards?: boolean;
        /**
         * The default is {@link PREFILTER_MIN_BYTES}. A test uses 0
         */
        prefilterMinBytes?: number;
    } = {},
): KeywordMatcher => {
    const trieKeywords = keywords.map((keyword) => textEncoder.encode(toAsciiLowerCase(keyword)));
    const { charClass, transitions, outputs, stateCount, classCount, firstOutputOffset, depths, depthShift } =
        createAutomaton(trieKeywords);
    const hasNonAsciiKeyword = charClass.subarray(ASCII_SIZE).some((cls) => cls !== 0);
    // Keywords with a guard: when the automaton completes a keyword, `checkGuards()` reads the characters after it
    // and returns the id of the keywords whose guard is met (or that have no guard).
    // `outputs` gets a new entry for each subset of the keywords of a state, so an id is `state` or an added entry.
    const guardTables = keywords.map((_, index) => {
        const guard = guards[index];
        return guard === undefined ? undefined : createGuardTable(guard);
    });
    const guardMins = keywords.map((_, index) => guards[index]?.min ?? 0);
    const hasGuards = guardTables.some((table) => table !== undefined);
    const needsCheck = new Uint8Array(stateCount);
    outputs.forEach((output, state) => {
        if (output.some((keywordIndex) => guardTables[keywordIndex] !== undefined)) {
            needsCheck[state] = 1;
        }
    });
    // [not met, met] for each keyword. It is counted only for the profile
    let guardCounts = options.countGuards ? new Float64Array(keywords.length * 2) : undefined;
    // How many places a place whose guard is not met stands for. See GUARD_COUNT_SAMPLE_INTERVAL
    let unmetWeight = 1;
    let prefilteredInputCount = 0;
    const subsetIds = new Map<string, number>();
    /**
     * Return the id of the keywords of the state that are found at the place, or -1 if none is found.
     * `lastIndex` is the index of the last character of the keywords.
     * It reads at most 255 characters after the place for each guard, and it does not change the state of the scan.
     */
    const checkGuards = (input: string | Uint8Array, state: number, lastIndex: number): number => {
        const output = outputs[state] as number[];
        const isText = typeof input === "string";
        let metCount = 0;
        for (let i = 0; i < output.length; i++) {
            const keywordIndex = output[i] as number;
            const table = guardTables[keywordIndex];
            if (table === undefined) {
                metCount++;
                continue;
            }
            const min = guardMins[keywordIndex] as number;
            const met = isText
                ? isGuardMetInText(input, lastIndex + 1, table, min)
                : isGuardMetInBytes(input, lastIndex + 1, table, min);
            if (guardCounts) {
                if (met) {
                    (guardCounts[keywordIndex * 2 + 1] as number)++;
                } else {
                    (guardCounts[keywordIndex * 2] as number) += unmetWeight;
                }
            }
            if (met) {
                metCount++;
            }
        }
        if (metCount === output.length) {
            return state;
        }
        if (metCount === 0) {
            return -1;
        }
        // Some keywords of the state are found: the id is for these keywords.
        // This is rare: two patterns share a keyword and differ in the guard
        const matched = output.filter((keywordIndex) => {
            const table = guardTables[keywordIndex];
            if (table === undefined) {
                return true;
            }
            const min = guardMins[keywordIndex] as number;
            return isText
                ? isGuardMetInText(input, lastIndex + 1, table, min)
                : isGuardMetInBytes(input, lastIndex + 1, table, min);
        });
        const key = `${state}:${matched.join(",")}`;
        const knownId = subsetIds.get(key);
        if (knownId !== undefined) {
            return knownId;
        }
        const id = outputs.length;
        outputs.push(matched);
        subsetIds.set(key, id);
        return id;
    };
    type Prefilter = { tables: KeywordPrefilter; candidates: Int32Array };
    // undefined if the platform can not have a prefilter
    const getPrefilter = lazy((): { prefilter: Prefilter | undefined } => {
        const tables = createKeywordPrefilter(trieKeywords, guards);
        return {
            prefilter: tables && {
                tables,
                candidates: new Int32Array(PREFILTER_CHUNK_WORDS + 1),
            },
        };
    });
    let scannedBytes = 0;
    // The state of the choice between the prefilter and reading in order. It changes only the speed, not the hits
    let windowWords = 0;
    let windowCandidates = 0;
    let pauseBytes = 0;
    /**
     * Count the candidates, and pause the prefilter if a window has too many
     */
    const judgePrefilter = (words: number, candidates: number): void => {
        windowWords += words;
        windowCandidates += candidates;
        if (windowWords < PREFILTER_WINDOW_WORDS) {
            return;
        }
        if (windowCandidates * MIN_WINDOW_WORDS_PER_CANDIDATE > windowWords) {
            pauseBytes = PREFILTER_PAUSE_BYTES;
        }
        windowWords = 0;
        windowCandidates = 0;
    };
    /**
     * Return the prefilter if the bytes should be read with it
     */
    const choosePrefilter = (bytes: Uint8Array): Prefilter | undefined => {
        unmetWeight = 1;
        // The words are read from memory as Int32, so they have to be aligned
        if (bytes.byteOffset % WORD_SIZE !== 0) {
            return undefined;
        }
        scannedBytes += bytes.length;
        if (scannedBytes < (options.prefilterMinBytes ?? PREFILTER_MIN_BYTES)) {
            return undefined;
        }
        if (pauseBytes > 0) {
            pauseBytes -= bytes.length;
            return undefined;
        }
        const { prefilter } = getPrefilter();
        if (prefilter === undefined || guardCounts === undefined) {
            return prefilter;
        }
        const isSample = ++prefilteredInputCount % GUARD_COUNT_SAMPLE_INTERVAL === 0;
        unmetWeight = isSample ? GUARD_COUNT_SAMPLE_INTERVAL : 0;
        return isSample ? undefined : prefilter;
    };
    // The scan loops write the hits to this buffer, and `scan()` returns a copy of the used part.
    // It is the only state of the matcher that changes, and it is not visible from outside:
    // a scan runs to the end synchronously, so two scans never use the buffer at the same time.
    let buffer = new Int32Array(INITIAL_POSITIONS_SIZE);
    let writtenLength = 0;
    // The last index that the scan of the candidates recorded, or -1
    let lastIndex = -1;
    /**
     * Write [state, index] of a hit to the buffer, if the guard of a keyword of the state is met
     */
    const recordHit = (input: string | Uint8Array, offset: number, index: number): void => {
        if (index <= lastIndex) {
            // The scan of the candidates recorded it
            return;
        }
        let id = offset / classCount;
        if (hasGuards && needsCheck[id] === 1) {
            id = checkGuards(input, id, index);
            if (id < 0) {
                // no keyword is found here: nothing is recorded
                return;
            }
        }
        if (writtenLength >= buffer.length) {
            const grown = new Int32Array(buffer.length * 2);
            grown.set(buffer);
            buffer = grown;
        }
        buffer[writtenLength] = id;
        buffer[writtenLength + 1] = index;
        writtenLength += 2;
    };
    const lastOffsets = new Int32Array(1);
    /**
     * Scan the bytes with the prefilter while it has few candidates, and return the index of the rest.
     * No keyword starts before the index, apart from the ones that are recorded
     */
    const scanCandidates = (bytes: Uint8Array): number => {
        const filter = choosePrefilter(bytes);
        if (filter === undefined) {
            return 0;
        }
        const { tables, candidates } = filter;
        const words = new Int32Array(bytes.buffer, bytes.byteOffset, Math.floor(bytes.length / WORD_SIZE));
        // The last word has no next word
        const wordCount = words.length - 1;
        let rest = 0;
        for (let from = 0; from < wordCount; from += PREFILTER_CHUNK_WORDS) {
            const to = Math.min(from + PREFILTER_CHUNK_WORDS, wordCount);
            const count = findCandidateWords(tables, words, from, to, candidates);
            judgePrefilter(to - from, count);
            if (pauseBytes > 0 || count * MIN_CHUNK_WORDS_PER_CANDIDATE > PREFILTER_CHUNK_WORDS) {
                break;
            }
            for (let i = 0; i < count; i++) {
                const wordStart = (candidates[i] as number) * WORD_SIZE;
                const startLimit = wordStart + WORD_SIZE;
                let offset = 0;
                for (let index = wordStart; ; index++) {
                    index = scanCandidate(
                        transitions,
                        charClass,
                        depths,
                        depthShift,
                        bytes,
                        index,
                        offset,
                        startLimit,
                        firstOutputOffset,
                        lastOffsets,
                    );
                    if (index < 0) {
                        break;
                    }
                    offset = lastOffsets[0] as number;
                    // The scan from an earlier candidate records all keywords that end where it reads
                    if (index > lastIndex) {
                        recordHit(bytes, offset, index);
                        lastIndex = index;
                    }
                }
            }
            rest = to * WORD_SIZE;
        }
        return rest;
    };
    /**
     * Scan the bytes with the prefilter, and read the rest in order with the automaton
     */
    const scanBytes = (bytes: Uint8Array, start: number): void => {
        const end = bytes.length;
        let offset = 0;
        for (let i = start === 0 ? scanCandidates(bytes) : start; i < end; i++) {
            i = scanToOutput(transitions, charClass, bytes, i, end, offset, firstOutputOffset, lastOffsets);
            offset = lastOffsets[0] as number;
            if (offset >= firstOutputOffset) {
                recordHit(bytes, offset, i);
            }
        }
    };
    /**
     * Read a character that is not ASCII as its UTF-8 bytes, and return the offset of the last state.
     * A keyword ends at the end of a character, so only the last state can have an output
     */
    const readNonAscii = (codePoint: number, startOffset: number): number => {
        const read = (offset: number, byte: number): number => {
            return transitions[offset + (charClass[byte] as number)] as number;
        };
        let offset = startOffset;
        if (codePoint < 0x800) {
            offset = read(offset, 0xc0 | (codePoint >> 6));
        } else {
            if (codePoint < 0x10000) {
                offset = read(offset, 0xe0 | (codePoint >> 12));
            } else {
                offset = read(offset, 0xf0 | (codePoint >> 18));
                offset = read(offset, 0x80 | ((codePoint >> 12) & 0x3f));
            }
            offset = read(offset, 0x80 | ((codePoint >> 6) & 0x3f));
        }
        return read(offset, 0x80 | (codePoint & 0x3f));
    };
    const scanText = (text: string, start: number): void => {
        // Local variables: the loop does not read the variables of the closure
        const table = transitions;
        const classes = charClass;
        const outputStart = firstOutputOffset | 0;
        let offset = 0;
        for (let i = start, length = text.length; i < length; i++) {
            const code = text.charCodeAt(i);
            if (code < ASCII_SIZE) {
                offset = table[(offset + (classes[code] as number)) | 0] as number;
            } else if (!hasNonAsciiKeyword) {
                // The first state: no keyword has the character
                offset = 0;
                continue;
            } else {
                const codePoint = text.codePointAt(i) as number;
                offset = readNonAscii(codePoint, offset);
                if (codePoint > 0xffff) {
                    // The index of the hit is the last code unit of the character
                    i++;
                }
            }
            if (offset >= outputStart) {
                recordHit(text, offset, i);
            }
        }
    };
    const noHits: KeywordHits = {
        found: new Uint8Array(keywords.length),
        positions: new Int32Array(0),
        count: 0,
    };
    const scan = (input: string | Uint8Array, start: number = 0): KeywordHits => {
        if (keywords.length === 0) {
            return noHits;
        }
        writtenLength = 0;
        lastIndex = -1;
        unmetWeight = 1;
        if (typeof input === "string") {
            scanText(input, start);
        } else {
            scanBytes(input, start);
        }
        const length = writtenLength;
        if (length === 0) {
            // Most inputs have no keyword. Nothing is created for them
            return noHits;
        }
        const positions = buffer.slice(0, length);
        const found = new Uint8Array(keywords.length);
        for (let i = 0; i < length; i += 2) {
            const output = outputs[positions[i] as number] as number[];
            for (let j = 0; j < output.length; j++) {
                found[output[j] as number] = 1;
            }
        }
        return { found, positions, count: length / 2 };
    };
    return {
        keywords,
        guards: keywords.map((_, index) => guards[index]),
        setGuardCounting(enabled: boolean): void {
            if (enabled === (guardCounts !== undefined)) {
                return;
            }
            guardCounts = enabled && hasGuards ? new Float64Array(keywords.length * 2) : undefined;
        },
        takeGuardCounts(): KeywordGuardCount[] {
            if (!guardCounts) {
                return [];
            }
            const counts: KeywordGuardCount[] = [];
            for (let keywordIndex = 0; keywordIndex < keywords.length; keywordIndex++) {
                const met = guardCounts[keywordIndex * 2 + 1] as number;
                const found = (guardCounts[keywordIndex * 2] as number) + met;
                if (found > 0) {
                    counts.push({ keywordIndex, found, met });
                }
            }
            guardCounts.fill(0);
            return counts;
        },
        match(text: string): Readonly<Uint8Array> {
            return scan(text).found;
        },
        scan,
        keywordsOfState(state: number): readonly number[] {
            return outputs[state] ?? [];
        },
    };
};

const MAX_CACHE_SIZE = 32;
const matcherCache = new Map<string, KeywordMatcher>();
/**
 * Return a cached matcher for the keywords.
 */
export const getKeywordMatcher = (
    keywords: readonly string[],
    guards: readonly (KeywordGuard | undefined)[] = [],
): KeywordMatcher => {
    // keywords may contain "\n", so join() is ambiguous
    const key = JSON.stringify([keywords, keywords.map((_, index) => keywordGuardKey(guards[index]))]);
    const cached = matcherCache.get(key);
    if (cached) {
        return cached;
    }
    if (matcherCache.size >= MAX_CACHE_SIZE) {
        matcherCache.clear();
    }
    const matcher = createKeywordMatcher(keywords, guards);
    matcherCache.set(key, matcher);
    return matcher;
};
