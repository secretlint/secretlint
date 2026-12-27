/**
 * Find the places of UTF-8 bytes where a keyword may start, without reading each byte in order.
 *
 * It reads 4 bytes ("a word") at a time, and looks up the first 2 bytes and the last 2 bytes in two tables.
 * An entry of a table has one bit for each group of keywords: the bit is 1 if a keyword of the group may have
 * these 2 bytes there. The AND of the entries of a word and of the next word is 0 for almost all words,
 * and a word whose result is not 0 is a candidate.
 *
 * - No lookup needs the result of the one before, so a processor runs them at the same time.
 * - No branch depends on the content, so a processor does not guess wrong.
 *
 * A keyword that starts in a word always makes the word a candidate, so nothing is missed.
 * A candidate may have no keyword: the caller checks it with the automaton of the keyword matcher.
 *
 * The groups are made from the keywords only. Nothing here depends on what contents are usually like.
 */
import { createTableBuffer } from "./table-buffer.js";
import type { KeywordGuard } from "./keyword-guard.js";

export type KeywordPrefilter = {
    /**
     * The entries for the first 2 bytes of a word.
     * Bit `n` is for the word where a keyword of the group `n` starts, and bit `n + 16` is for the next word
     */
    readonly firstHalves: Int32Array;
    /**
     * The entries for the last 2 bytes of a word
     */
    readonly lastHalves: Int32Array;
    /**
     * `starts[hash of 4 bytes]` is 1 if a keyword may start with the 4 bytes.
     * All of them are 1 if the keywords can start with too many combinations. Then only the two tables narrow down
     * the places, and the matcher stops using the prefilter if too many are left
     */
    readonly starts: Uint8Array;
};

const WORD_SIZE = 4;
const GROUP_COUNT = 16;
/**
 * The number of the 2 bytes in a word and the next word
 */
const HALF_COUNT = 4;
/**
 * It clears the bit that differs between "a" and "A", so both cases of a letter are one value.
 * Some other characters also get the same value, such as "-" and CR. The automaton tells them apart
 */
const FOLD_BYTE = 0xdf;
const FOLD_WORD = 0xdfdfdfdf;
const FOLDED_BYTES = Array.from({ length: 256 }, (_, byte) => byte).filter((byte) => (byte & FOLD_BYTE) === byte);
const HASH_BITS = 17;
const HASH_SHIFT = 32 - HASH_BITS;
const HASH_MULTIPLIER = 0x9e3779b1;
/**
 * The most combinations of 4 bytes to write to `starts`, for all keywords together.
 * One short keyword with a wide guard can start with more than 100,000 combinations, so many of them take
 * a long time to write, and they fill the table
 */
const MAX_START_COUNT = 1 << 20;

const isLittleEndian = new Uint8Array(new Uint32Array([1]).buffer)[0] === 1;

/**
 * The folded bytes that can be at a place, or undefined if any byte can be there
 */
type ByteSet = readonly number[] | undefined;
type Half = {
    readonly low: ByteSet;
    readonly high: ByteSet;
    /**
     * The same number for the same sets
     */
    readonly id: number;
    /**
     * The part of all 2 bytes that are in the sets
     */
    readonly share: number;
};
/**
 * Put the entries in groups, and return the group of each entry.
 * The share of the words that become a candidate for a group is about the product of the shares of its halves,
 * so an entry goes to the group where the product grows least.
 */
const assignGroups = (entries: readonly (readonly Half[])[], idCount: number): Map<readonly Half[], number> => {
    const product = (shares: readonly number[]) => shares.reduce((total, share) => total * Math.min(share, 1), 1);
    const groups = Array.from({ length: GROUP_COUNT }, () => ({
        hasId: Array.from({ length: HALF_COUNT }, () => new Uint8Array(idCount)),
        shares: Array.from({ length: HALF_COUNT }, () => 0),
        product: 0,
    }));
    // The entries that match most words go first, so the others stay away from them
    const sorted = entries
        .map((halves) => ({ halves, share: product(halves.map((half) => half.share)) }))
        .sort((a, b) => b.share - a.share);
    const groupOf = new Map<readonly Half[], number>();
    for (const { halves } of sorted) {
        let bestGroup = 0;
        let bestGrowth = Number.POSITIVE_INFINITY;
        let bestProduct = 0;
        for (let index = 0; index < GROUP_COUNT; index++) {
            const group = groups[index] as (typeof groups)[number];
            let grown = 1;
            for (let i = 0; i < HALF_COUNT; i++) {
                const half = halves[i] as Half;
                const share = group.shares[i] as number;
                grown *= Math.min((group.hasId[i] as Uint8Array)[half.id] === 1 ? share : share + half.share, 1);
            }
            if (grown - group.product < bestGrowth) {
                bestGrowth = grown - group.product;
                bestGroup = index;
                bestProduct = grown;
            }
        }
        const group = groups[bestGroup] as (typeof groups)[number];
        group.product = bestProduct;
        halves.forEach((half, i) => {
            const hasId = group.hasId[i] as Uint8Array;
            if (hasId[half.id] === 0) {
                hasId[half.id] = 1;
                (group.shares[i] as number) += half.share;
            }
        });
        groupOf.set(halves, bestGroup);
    }
    return groupOf;
};

const hashOf = (word: number): number => Math.imul(word, HASH_MULTIPLIER) >>> HASH_SHIFT;

/**
 * Create the empty tables. Their size does not depend on the keywords, so a caller can share them between threads
 * before one of the threads writes them.
 * It returns undefined if the platform is big-endian, where the bytes of a word are in the other order.
 */
export const createEmptyPrefilter = (): KeywordPrefilter | undefined => {
    if (!isLittleEndian) {
        return undefined;
    }
    return {
        firstHalves: new Int32Array(createTableBuffer((1 << 16) * Int32Array.BYTES_PER_ELEMENT)),
        lastHalves: new Int32Array(createTableBuffer((1 << 16) * Int32Array.BYTES_PER_ELEMENT)),
        starts: new Uint8Array(createTableBuffer(1 << HASH_BITS)),
    };
};

/**
 * Write the empty tables for the keywords. A keyword is its UTF-8 bytes, with ASCII letters in any case.
 */
export const writeKeywordPrefilter = (
    { firstHalves, lastHalves, starts }: KeywordPrefilter,
    keywords: readonly Uint8Array[],
    guards: readonly (KeywordGuard | undefined)[],
): void => {
    let startCount = 0;
    const entries: Half[][] = [];
    const halfIds = new Map<string, number>();
    const createHalf = (low: ByteSet, high: ByteSet): Half => {
        const key = JSON.stringify([low, high]);
        const id = halfIds.get(key) ?? halfIds.size;
        halfIds.set(key, id);
        const shareOf = (set: ByteSet) => (set === undefined ? 1 : set.length / FOLDED_BYTES.length);
        return { low, high, id, share: shareOf(low) * shareOf(high) };
    };
    for (let index = 0; index < keywords.length; index++) {
        const keyword = keywords[index] as Uint8Array;
        const guard = guards[index];
        const guardBytes = guard
            ? [...new Set(Array.from(guard.chars, (char) => char.charCodeAt(0) & FOLD_BYTE))]
            : undefined;
        // The bytes that can be at `place` from the start of the keyword
        const bytesAt = (place: number): ByteSet => {
            if (place < 0) {
                return undefined;
            }
            if (place < keyword.length) {
                return [(keyword[place] as number) & FOLD_BYTE];
            }
            return guard && place < keyword.length + guard.min ? guardBytes : undefined;
        };
        const [set0, set1, set2, set3] = [0, 1, 2, 3].map((place) => bytesAt(place) ?? FOLDED_BYTES) as [
            readonly number[],
            readonly number[],
            readonly number[],
            readonly number[],
        ];
        startCount += set0.length * set1.length * set2.length * set3.length;
        if (startCount <= MAX_START_COUNT) {
            for (const byte0 of set0) {
                for (const byte1 of set1) {
                    for (const byte2 of set2) {
                        for (const byte3 of set3) {
                            starts[hashOf(byte0 | (byte1 << 8) | (byte2 << 16) | (byte3 << 24))] = 1;
                        }
                    }
                }
            }
        }
        // The keyword can start at each byte of a word
        for (let start = 0; start < WORD_SIZE; start++) {
            entries.push([0, 2, 4, 6].map((place) => createHalf(bytesAt(place - start), bytesAt(place + 1 - start))));
        }
    }
    if (startCount > MAX_START_COUNT) {
        starts.fill(1);
    }
    const groupOf = assignGroups(entries, halfIds.size);
    // Collect the bits of the same half, because writing them to the table can take many entries
    const bitsOf = [new Map<number, { half: Half; bits: number }>(), new Map<number, { half: Half; bits: number }>()];
    for (const halves of entries) {
        const group = groupOf.get(halves) as number;
        halves.forEach((half, i) => {
            const bit = 1 << (i < 2 ? group : group + GROUP_COUNT);
            const map = bitsOf[i % 2] as Map<number, { half: Half; bits: number }>;
            const collected = map.get(half.id);
            if (collected) {
                collected.bits |= bit;
            } else {
                map.set(half.id, { half, bits: bit });
            }
        });
    }
    bitsOf.forEach((map, i) => {
        const table = i === 0 ? firstHalves : lastHalves;
        for (const { half, bits } of map.values()) {
            for (const high of half.high ?? FOLDED_BYTES) {
                for (const low of half.low ?? FOLDED_BYTES) {
                    (table[(high << 8) | low] as number) |= bits;
                }
            }
        }
    });
};

/**
 * Write the indexes of the candidate words of [from, to) to `candidates`, and return the number of them.
 * It also reads the word at `to`. `candidates` needs one more element than the number of the words.
 *
 * It writes each index, and moves to the next element only if the word is a candidate, so it has no branch for it.
 */
const collectWords = (
    firstHalves: Int32Array,
    lastHalves: Int32Array,
    words: Int32Array,
    from: number,
    to: number,
    candidates: Int32Array,
): number => {
    let count = 0;
    let index = from | 0;
    const end = to | 0;
    let word = ((words[index] as number) & FOLD_WORD) | 0;
    let bits = ((firstHalves[word & 0xffff] as number) & (lastHalves[word >>> 16] as number)) | 0;
    while (index < end) {
        candidates[count] = index;
        index = (index + 1) | 0;
        word = ((words[index] as number) & FOLD_WORD) | 0;
        const nextBits = ((firstHalves[word & 0xffff] as number) & (lastHalves[word >>> 16] as number)) | 0;
        // `x` is from 0 to 0xffff, so the top bit of `-x` is 1 if `x` is not 0
        count = (count + (-(bits & (nextBits >>> 16)) >>> 31)) | 0;
        bits = nextBits;
    }
    return count;
};
/**
 * Keep the candidates that have the first 4 bytes of a keyword at one of the 4 bytes of the word
 */
const keepStarts = (starts: Uint8Array, words: Int32Array, candidates: Int32Array, length: number): number => {
    let count = 0;
    for (let i = 0; i < length; i = (i + 1) | 0) {
        const index = (candidates[i] as number) | 0;
        candidates[count] = index;
        const word = ((words[index] as number) & FOLD_WORD) | 0;
        const next = ((words[(index + 1) | 0] as number) & FOLD_WORD) | 0;
        const isStart =
            (starts[Math.imul(word, HASH_MULTIPLIER) >>> HASH_SHIFT] as number) |
            (starts[Math.imul((word >>> 8) | (next << 24), HASH_MULTIPLIER) >>> HASH_SHIFT] as number) |
            (starts[Math.imul((word >>> 16) | (next << 16), HASH_MULTIPLIER) >>> HASH_SHIFT] as number) |
            (starts[Math.imul((word >>> 24) | (next << 8), HASH_MULTIPLIER) >>> HASH_SHIFT] as number);
        count = (count + isStart) | 0;
    }
    return count;
};
/**
 * Write the indexes of the words of [from, to) where a keyword may start to `candidates`, in order,
 * and return the number of them. It also reads the word at `to`.
 */
export const findCandidateWords = (
    { firstHalves, lastHalves, starts }: KeywordPrefilter,
    words: Int32Array,
    from: number,
    to: number,
    candidates: Int32Array,
): number => {
    const count = collectWords(firstHalves, lastHalves, words, from, to, candidates);
    return count === 0 ? 0 : keepStarts(starts, words, candidates, count);
};
