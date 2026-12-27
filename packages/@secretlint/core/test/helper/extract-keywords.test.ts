import assert from "node:assert";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { extractKeywords } from "../../src/helper/extract-keywords.js";
import { builtinRules } from "../../src/builtin/index.js";

describe("extractKeywords", () => {
    const cases: [RegExp, string[] | undefined][] = [
        [/AKIA[0-9A-Z]{16}/, ["AKIA"]],
        [/password\s*=\s*(?<password>[\w!@#]{1,256})\b.*/u, ["password"]],
        [/PASSWORD\s*=/i, ["password"]],
        [/(ghp|gho|ghs)_[A-Za-z0-9]{36}/, ["ghp", "gho", "ghs"]],
        [/BEGIN (RSA |EC )?PRIVATE KEY/, ["PRIVATE KEY"]],
        [/a(bc)?def/, ["def"]],
        [/se?cret/, ["cret"]],
        [/abc+def/, ["abc"]],
        [/\x41BCD/, ["BCD"]],
        [/(?=.*token)abc/, ["token"]],
        [/tok(?!en)xyz/, ["tok"]],
        [/hooks\.slack\.com\//, ["hooks.slack.com/"]],
        [/[0-9a-f]{64}/, undefined],
        [/(?:foo|ba)x/, undefined],
        [/ab|cdef/, undefined],
        [/.*/, undefined],
        [/(?<!\p{L})ab/u, undefined],
        [/tökén/, ["tökén"]],
        [/パスワード[::]\s*\w+/u, ["パスワード"]],
        [/(password|パスワード)=/i, ["password", "パスワード"]],
        // One character is three bytes
        [/鍵\d+/u, ["鍵"]],
        [/é\d+/u, undefined],
        // "é" also matches "É" with the "i" flag
        [/abcé秘密/iu, ["秘密"]],
        // With the "u" flag, a quantifier is for the whole character
        [/abc🔑?def/u, ["abc"]],
        [/🔑+\d/u, ["🔑"]],
        [/🔑{2}abc/, ["abc"]],
        [/abc/v, undefined],
    ];
    for (const [regex, expected] of cases) {
        it(`${regex} -> ${JSON.stringify(expected)}`, () => {
            assert.deepStrictEqual(extractKeywords(regex), expected);
        });
    }
    it("finds or declares keywords in every pattern of the built-in rules, and every match of the snapshot inputs contains one", () => {
        const snapshotDirectory = path.join(path.dirname(fileURLToPath(import.meta.url)), "../builtin/rules");
        const inputs: string[] = [];
        const walk = (directory: string) => {
            for (const dirent of fs.readdirSync(directory, { withFileTypes: true })) {
                const filePath = path.join(directory, dirent.name);
                if (dirent.isDirectory()) {
                    walk(filePath);
                } else if (dirent.name.startsWith("input")) {
                    inputs.push(fs.readFileSync(filePath, "latin1"));
                }
            }
        };
        walk(snapshotDirectory);
        for (const rule of builtinRules) {
            for (const pattern of rule.patterns ?? []) {
                // A pattern without a fixed string, such as Telegram's, declares a keyword with a guard.
                const keywords =
                    extractKeywords(pattern.pattern) ??
                    pattern.keywords?.map((keyword) => (typeof keyword === "string" ? keyword : keyword.keyword));
                assert.ok(keywords, `no keyword: ${pattern.pattern}`);
                const regex = new RegExp(pattern.pattern.source, pattern.pattern.flags.replace("g", "") + "g");
                for (const input of inputs) {
                    const lowerInput = input.toLowerCase();
                    for (const match of input.matchAll(regex)) {
                        assert.ok(
                            keywords.some((keyword) => lowerInput.includes(keyword.toLowerCase())),
                            `${pattern.pattern} matched ${JSON.stringify(match[0])} without ${JSON.stringify(keywords)}`,
                        );
                    }
                }
            }
        }
    });
    it("has only characters that match nothing else with the `i` flag, apart from ASCII letters", () => {
        // A character class of all characters that the keywords can have. No other character should match it
        let characterClass = "";
        const others: string[] = [];
        for (let code = 0x80; code <= 0x10ffff; code++) {
            if (code === 0xd800) {
                code = 0xe000;
            }
            const char = String.fromCodePoint(code);
            if (extractKeywords(new RegExp(`${char}{3}a${char}bc`, "iu"))?.[0] === `a${char}bc`) {
                characterClass += char;
            } else {
                others.push(char);
            }
        }
        const regex = new RegExp(`[${characterClass}]`, "iu");
        assert.ok(others.length > 1000);
        assert.deepStrictEqual(
            others.filter((char) => regex.test(char)),
            [],
        );
        assert.ok(!regex.test("abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ"));
    });
    it("does not return a keyword that a match of a random pattern does not contain", () => {
        // A small grammar of patterns and texts. A wrong keyword makes a pattern miss a match.
        // mulberry32: a small random number generator with a seed, so that a failure can be reproduced
        let seed = 1;
        const random = (n: number) => {
            seed = (seed + 0x6d2b79f5) | 0;
            let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
            t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
            return Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * n);
        };
        const pick = (text: string) => {
            const characters = Array.from(text);
            return characters[random(characters.length)] as string;
        };
        const alphabet = "abck-_éあ🔑";
        const atom = (depth: number): string => {
            const r = random(10);
            if (r < 5) return pick(alphabet);
            if (r === 5) return "[ab]";
            if (r === 6) return ".";
            if (r === 7 && depth < 3) return `(${sequence(depth + 1)}${random(2) ? `|${sequence(depth + 1)}` : ""})`;
            if (r === 8 && depth < 3) {
                return `${["(?=", "(?!", "(?<=", "(?<!", "(?:"][random(5)]}${sequence(depth + 1)})`;
            }
            return `\\${pick("-_")}`;
        };
        const sequence = (depth: number): string => {
            let text = "";
            const length = 1 + random(6);
            for (let i = 0; i < length; i++) {
                text += atom(depth);
                if (random(4) === 0) text += ["?", "*", "+", "{0,2}", "{2}", "{1,}"][random(6)];
            }
            return text;
        };
        let checked = 0;
        for (let i = 0; i < 5000; i++) {
            const source = sequence(0) + (random(5) === 0 ? `|${sequence(0)}` : "");
            let regex: RegExp;
            try {
                regex = new RegExp(source, ["", "i", "iu", "u"][random(4)]);
            } catch {
                continue;
            }
            const keywords = extractKeywords(regex);
            if (!keywords) continue;
            checked++;
            for (let j = 0; j < 100; j++) {
                let text = "";
                const length = random(30);
                for (let k = 0; k < length; k++) text += pick(`${alphabet}ABÉ`);
                if (regex.test(text)) {
                    const lowerText = text.toLowerCase();
                    assert.ok(
                        keywords.some((keyword) => lowerText.includes(keyword.toLowerCase())),
                        `${regex} matched ${JSON.stringify(text)} without ${JSON.stringify(keywords)}`,
                    );
                }
            }
        }
        assert.ok(checked > 100, `only ${checked} patterns had keywords`);
    });
});
