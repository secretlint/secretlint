import assert from "node:assert";
import { type KeywordGuard, parseKeywordGuard } from "../../src/helper/keyword-guard.js";
import { createKeywordMatcher } from "../../src/helper/keyword-matcher.js";
import { createEmptyPrefilter, findCandidateWords, writeKeywordPrefilter } from "../../src/helper/keyword-prefilter.js";

type Guards = (KeywordGuard | undefined)[];
/**
 * [index of the last character, keywords] of each hit
 */
const createScan = (keywords: string[], guards: Guards) => {
    const matcher = createKeywordMatcher(keywords, guards, { prefilterMinBytes: 0 });
    return (input: string | Uint8Array, start?: number) => {
        const { positions, count, found } = matcher.scan(input, start);
        const hits = Array.from({ length: count }, (_, i) => [
            positions[i * 2 + 1],
            [...matcher.keywordsOfState(positions[i * 2] as number)].sort((a, b) => a - b),
        ]);
        return { hits, found: [...found] };
    };
};
// A string is always read by the automaton from the start to the end, so it gives the expected result.
// The indexes are the same for ASCII
const assertSameAsText = (scan: ReturnType<typeof createScan>, text: string, start?: number) => {
    assert.deepStrictEqual(scan(new TextEncoder().encode(text), start), scan(text, start), JSON.stringify(text));
};
const encode = (text: string) => new TextEncoder().encode(text);
let seed = 1;
const random = (max: number): number => {
    seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff;
    return (seed >>> 8) % max;
};
const randomText = (alphabet: string, length: number): string =>
    Array.from({ length }, () => alphabet[random(alphabet.length)]).join("");

describe("keyword-prefilter", () => {
    it("finds a keyword at any place", () => {
        const guard = parseKeywordGuard("[A-Z0-9]{5,}");
        const scan = createScan(["ghp_", "hp", "key", "secret_access"], [undefined, guard, guard, undefined]);
        for (const filler of [" ", "a", "gh", "KE"]) {
            for (const target of ["ghp_", "GHP_", "hpABCDE", "keyABCDE", "keyABCD", "Secret_Access"]) {
                const text = filler.repeat(60).slice(0, 60);
                for (let i = 0; i <= text.length - target.length; i++) {
                    assertSameAsText(scan, `${text.slice(0, i)}${target}${text.slice(i + target.length)}`);
                }
            }
        }
    });
    it("finds the same keywords as the automaton on random texts", () => {
        let hitCount = 0;
        for (let i = 0; i < 300; i++) {
            // Few keywords in many characters use the prefilter, and many keywords in few characters stop it
            const alphabet = i % 2 === 0 ? "abAB_-" : "abcdefghijklmnopqrstuvwxyzABCD_-.: \n\r0123";
            const keywords = Array.from({ length: 1 + random(8) }, () =>
                randomText(alphabet, 3 + random(6)).toLowerCase(),
            );
            const guards = keywords.map(() =>
                random(2) === 0 ? parseKeywordGuard(`[a-zA-Z_]{${1 + random(6)},}`) : undefined,
            );
            const scan = createScan(keywords, guards);
            let text = randomText(alphabet, random(500));
            for (const keyword of keywords) {
                text += keyword + randomText(alphabet, random(20));
            }
            assertSameAsText(scan, text, random(4) === 0 ? random(5) : 0);
            hitCount += scan(text).hits.length;
        }
        assert.ok(hitCount > 300);
    });
    it("finds the same non-ASCII keywords as the automaton that reads the bytes in order", () => {
        const keywords = ["パスワード", "鍵=", "é_", "\u212Aey", "🔑token", "ghp_"];
        const scan = createScan(keywords, []);
        const inOrder = createKeywordMatcher(keywords);
        let hitCount = 0;
        for (const filler of [" ", "a", "あ", "パス", "🔐", "é"]) {
            for (const target of ["パスワード", "鍵=", "é_", "\u212AEY", "KEY", "🔑Token", "GHP_", "パスワー"]) {
                // Each start in a word of 4 bytes
                for (let offset = 0; offset < 4; offset++) {
                    const bytes = encode(" ".repeat(offset) + filler.repeat(20) + target + filler.repeat(20));
                    const expected = inOrder.scan(bytes);
                    const { hits, found } = scan(bytes);
                    assert.deepStrictEqual(found, [...expected.found], `${filler} ${target}`);
                    assert.deepStrictEqual(
                        hits.map(([index]) => index),
                        Array.from({ length: expected.count }, (_, i) => expected.positions[i * 2 + 1]),
                    );
                    hitCount += hits.length;
                }
            }
        }
        assert.strictEqual(hitCount, 6 * 6 * 4);
    });
    it("finds the keywords after a part that has too many candidates", () => {
        const scan = createScan(["key", "ghp_"], []);
        // Longer than a chunk of the prefilter, which is 16 KiB
        const text = `${" ".repeat(20_000)}ghp_${" key".repeat(6_000)}${" ".repeat(20_000)}ghp_`;
        assertSameAsText(scan, text);
    });
    it("counts the places where the guard is not met", () => {
        const guard = parseKeywordGuard("[0-9]{5,}");
        const text = `${"key-12345 key-abcde ".repeat(20)}key-`;
        for (const input of [text, new TextEncoder().encode(text)]) {
            const matcher = createKeywordMatcher(["key-"], [guard], { countGuards: true });
            assert.strictEqual(matcher.scan(input).count, 20);
            assert.deepStrictEqual(matcher.takeGuardCounts(), [{ keywordIndex: 0, found: 41, met: 20 }]);
        }
    });
    it("estimates the places where the guard is not met from a sample of the inputs that it reads", () => {
        const guard = parseKeywordGuard("[0-9]{5,}");
        const bytes = new TextEncoder().encode(`${"key-12345 key-abcde ".repeat(20)}key-`);
        const matcher = createKeywordMatcher(["key-"], [guard], { countGuards: true, prefilterMinBytes: 0 });
        for (let i = 0; i < 64; i++) {
            assert.strictEqual(matcher.scan(bytes).count, 20);
        }
        // The number of the places where the guard is met is exact
        assert.deepStrictEqual(matcher.takeGuardCounts(), [{ keywordIndex: 0, found: 41 * 64, met: 20 * 64 }]);
    });
    it("scans bytes that are not aligned to 4 bytes", () => {
        const scan = createScan(["ghp_"], []);
        const text = `${" ".repeat(50)}ghp_${" ".repeat(50)}`;
        for (let offset = 0; offset < 4; offset++) {
            const bytes = new Uint8Array(200).subarray(offset, offset + text.length);
            bytes.set(new TextEncoder().encode(text));
            assert.deepStrictEqual(scan(bytes), scan(text));
        }
    });
    it("has only the words where a keyword may start as candidates", () => {
        const prefilter = createEmptyPrefilter();
        assert.ok(prefilter);
        writeKeywordPrefilter(prefilter, [encode("ghp_")], []);
        const words = new Int32Array(new TextEncoder().encode(`${"a".repeat(41)}GHP_${"a".repeat(55)}`).buffer);
        const candidates = new Int32Array(words.length);
        const count = findCandidateWords(prefilter, words, 0, words.length - 1, candidates);
        assert.deepStrictEqual([...candidates.subarray(0, count)], [10]);
    });
    it("finds the keywords when they can start with too many combinations of 4 characters", () => {
        const guards = Array.from({ length: 100 }, (_, i) => parseKeywordGuard(`[A-Za-z0-9_-]{${i + 2},}`));
        const keywords = [...guards.map(() => "x"), "ghp_"];
        const prefilter = createEmptyPrefilter();
        assert.ok(prefilter);
        writeKeywordPrefilter(prefilter, keywords.map(encode), guards);
        assert.ok(prefilter.starts.every((start) => start === 1));
        const filler = " ".repeat(300);
        assertSameAsText(
            createScan(keywords, guards),
            `${filler}xab${filler}ghp_${filler}x${"a".repeat(120)}${filler}`,
        );
    });
    it("finds a keyword that is shorter than 4 characters", () => {
        const guard = parseKeywordGuard("[a-z]{2,}");
        const scan = createScan(["a", "key", "ghp_"], [guard, undefined, undefined]);
        assertSameAsText(scan, "a abc ghp_ key a1 ".repeat(20));
    });
    describe("tables of another matcher", () => {
        const guard = parseKeywordGuard("[a-z]{2,}");
        const keywords = ["ghp_", "a", "a", "hp_"];
        const guards = [undefined, guard, undefined, undefined];
        const text = "a abc ghp_ hp_ a1 ".repeat(20);
        const bytes = new TextEncoder().encode(text);
        // What another thread gets in a message
        const cloneTables = (matcher: ReturnType<typeof createKeywordMatcher>) => structuredClone(matcher.getTables());
        it("finds the same keywords, and uses the same memory", () => {
            const first = createKeywordMatcher(keywords, guards, { prefilterMinBytes: 0 });
            const expected = first.scan(text);
            const tables = cloneTables(first);
            const second = createKeywordMatcher(keywords, guards, { prefilterMinBytes: 0, tables });
            assert.ok(tables.automaton.transitions.buffer instanceof SharedArrayBuffer);
            assert.deepStrictEqual(second.scan(text), expected);
            assert.deepStrictEqual(second.scan(bytes), expected);
            // The second matcher wrote the prefilter, and the first one sees it
            const starts = first.getTables().prefilter?.tables.starts;
            assert.ok(starts?.includes(1));
            assert.deepStrictEqual(first.scan(bytes), expected);
        });
        it("writes the prefilter once", () => {
            const first = createKeywordMatcher(keywords, guards, { prefilterMinBytes: 0 });
            const tables = cloneTables(first);
            const expected = first.scan(bytes);
            assert.strictEqual(tables.prefilter?.state[0], 2);
            // Empty tables have no candidate, so the matcher finds less if it reads them and does not write them.
            // The last bytes are read in order
            tables.prefilter.tables.starts.fill(0);
            const second = createKeywordMatcher(keywords, guards, { prefilterMinBytes: 0, tables });
            assert.ok(second.scan(bytes).count < expected.count);
        });
        it("reads in order while another thread writes the prefilter", () => {
            const first = createKeywordMatcher(keywords, guards, { prefilterMinBytes: 0 });
            const tables = cloneTables(first);
            assert.ok(tables.prefilter);
            Atomics.store(tables.prefilter.state, 0, 1);
            const second = createKeywordMatcher(keywords, guards, { prefilterMinBytes: 0, tables });
            assert.deepStrictEqual(second.scan(bytes), first.scan(text));
            assert.ok(!tables.prefilter.tables.starts.includes(1));
        });
    });
});
