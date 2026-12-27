import assert from "node:assert";
import { matchesInLine } from "../../src/helper/matches-in-line.js";

describe("matches-in-line", () => {
    it("is true for a regular expression that can not match a line feed", () => {
        for (const regex of [
            /ghp_[A-Za-z0-9]{36}/,
            /\bkey[-_:= ]+(?<secret>[^\n"']{8,}?)(?![\w-])/i,
            /(?<=token=)\S+|a.b\.c\/d/g,
            /^key=\d+$/m,
            /\x41\u0042\t\r[\]\\a-f]/,
            /[^\s]+@[\p{L}\d]+/u,
            /(?:a|b)*?c{2,3}/,
        ]) {
            assert.strictEqual(matchesInLine(regex), true, String(regex));
        }
    });
    it("is false for a regular expression that may match a line feed, or that looks at the start or the end", () => {
        for (const regex of [
            /key\s+value/,
            /key[\s\S]+?value/,
            /key[^"]+/,
            /key\nvalue/,
            /key\x0avalue/,
            /key\u000Avalue/,
            /key\cJvalue/,
            /key\Wvalue/,
            /key\Dvalue/,
            /key[\0-\x20]value/,
            /key\u{a}value/u,
            /key[\P{L}]value/u,
            /key\P{L}value/u,
            /key.value/s,
            /key.value/y,
            /[key]value/v,
            /^key/,
            /key$/,
            /(key)\1/,
            new RegExp("key\nvalue"),
            new RegExp("key\\12value"),
        ]) {
            assert.strictEqual(matchesInLine(regex), false, String(regex));
        }
    });
    it("is false for a group with modifiers", () => {
        let regex: RegExp;
        try {
            regex = new RegExp("key(?s:.)value");
        } catch {
            // The runtime does not support the syntax, so no pattern has it
            return;
        }
        assert.strictEqual(matchesInLine(regex), false);
    });
    it("finds the same matches in the lines as in the content, on random texts", () => {
        const parts = ["a", "b", ".", "\\b", "(?!a)", "(?=b)", "(?<!b)", "[^\\n]", "[^a]", "\\s", "\\S", "a?", "b*"];
        const alphabet = "ab \n\r-";
        const pick = <T>(items: ArrayLike<T>): T => items[Math.floor(Math.random() * items.length)] as T;
        let checkedCount = 0;
        for (let i = 0; i < 2000; i++) {
            const source = `${pick(parts)}${pick(parts)}ab${pick(parts)}${pick(parts)}`;
            const regex = new RegExp(source, pick(["g", "gm", "gi"]));
            if (!matchesInLine(regex)) {
                continue;
            }
            checkedCount++;
            const text = Array.from({ length: 30 }, () => pick(alphabet)).join("");
            let offset = 0;
            const inLines = text.split(/(?<=\n)/).flatMap((line) => {
                const start = offset;
                offset += line.length;
                return [...line.matchAll(regex)].map((match) => [start + match.index, match[0]]);
            });
            assert.deepStrictEqual(
                inLines,
                [...text.matchAll(regex)].map((match) => [match.index, match[0]]),
                `${regex} ${JSON.stringify(text)}`,
            );
        }
        assert.ok(checkedCount > 500);
    });
});
