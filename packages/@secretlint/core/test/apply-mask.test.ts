import assert from "node:assert";
import { describe, it } from "vitest";
import { applyMask, lintSource } from "../src/index.js";

const mask = (bytes: Buffer, secret: string) => {
    const content = bytes.toString().replace(/^\ufeff/, "");
    const start = content.indexOf(secret);
    return Buffer.from(applyMask(bytes, [{ range: [start, start + secret.length] }]));
};
describe("applyMask", () => {
    // Bytes that are not valid UTF-8, with a cut-off sequence, a lone continuation byte, and valid characters
    const invalid = Buffer.from([0xe3, 0x82, 0x83, 0xa0, 0xff, 0xf0, 0x9f, 0xe3, 0x81, 0x82, 0xf0, 0x9f, 0x98, 0x80]);
    it("masks only the range and keeps the other bytes", () => {
        const bytes = Buffer.concat([invalid, Buffer.from(" SECRET "), invalid, Buffer.from("\n")]);
        const expected = Buffer.concat([invalid, Buffer.from(" ****** "), invalid, Buffer.from("\n")]);
        assert.deepStrictEqual(mask(bytes, "SECRET"), expected);
    });
    it("does not count the byte order mark", () => {
        const bom = Buffer.from([0xef, 0xbb, 0xbf]);
        const bytes = Buffer.concat([bom, invalid, Buffer.from("SECRET")]);
        assert.deepStrictEqual(mask(bytes, "SECRET"), Buffer.concat([bom, invalid, Buffer.from("******")]));
    });
    it("keeps the valid characters next to a value that is not ASCII", () => {
        const bytes = Buffer.concat([Buffer.from("😀秘密。"), invalid]);
        const expected = Buffer.concat([Buffer.from("😀**。"), invalid]);
        assert.deepStrictEqual(mask(bytes, "秘密"), expected);
    });
    it("masks the whole run of invalid bytes if the range has a part of it", () => {
        const bytes = Buffer.concat([Buffer.from("あ"), Buffer.from([0x83, 0xff, 0xf0, 0x9f]), Buffer.from("い")]);
        const masked = Buffer.from(applyMask(bytes, [{ range: [1, 2] }]));
        const length = bytes.toString().length - 2;
        assert.strictEqual(masked.toString(), `あ${"*".repeat(length)}い`);
    });
    it("finds the same positions as the decoder for any bytes", () => {
        // A fixed sequence of numbers, so that the test has the same input every time
        let seed = 1;
        const next = (max: number) => {
            seed = (seed * 48271) % 2147483647;
            return seed % max;
        };
        const interesting = [0x41, 0x83, 0xa0, 0xbf, 0xc0, 0xc3, 0xe0, 0xe3, 0xed, 0xf0, 0xf4, 0xf5, 0xff, 0x9f];
        for (let i = 0; i < 2000; i++) {
            const before = Buffer.from(Array.from({ length: next(12) }, () => interesting[next(14)] as number));
            const bytes = Buffer.concat([before, Buffer.from("SECRET"), before]);
            assert.deepStrictEqual(
                mask(bytes, "SECRET"),
                Buffer.concat([before, Buffer.from("******"), before]),
                before.toString("hex"),
            );
        }
    });
    it("returns the same bytes without messages, and does not change the input", () => {
        const input = Buffer.from(invalid);
        assert.deepStrictEqual(Buffer.from(applyMask(input, [])), invalid);
        applyMask(input, [{ range: [0, 100] }]);
        assert.deepStrictEqual(input, invalid);
    });
    it("masks ranges in any order, ranges that overlap, and ranges past the end", () => {
        const masked = applyMask(Buffer.from("0123456789"), [
            { range: [7, 100] },
            { range: [1, 5] },
            { range: [2, 3] },
            { range: [6, 6] },
        ]);
        assert.strictEqual(Buffer.from(masked).toString(), "0****56***");
    });
    it("masks a whole large file without an object for each character", () => {
        const size = 2 * 1024 * 1024;
        const bytes = Buffer.alloc(size, "a");
        const before = process.memoryUsage();
        const masked = applyMask(bytes, [{ range: [0, size] }]);
        const after = process.memoryUsage();
        assert.ok(Buffer.from(masked).equals(Buffer.alloc(size, "*")));
        const used = after.heapUsed + after.external - before.heapUsed - before.external;
        assert.ok(used < 64 * 1024 * 1024, `${used} bytes are used`);
    });
    it("returns a string for a string, with the same result as the bytes", () => {
        const messages = [{ range: [7, 100] }, { range: [1, 5] }, { range: [2, 3] }, { range: [6, 6] }] as const;
        for (const content of ["0123456789", "\ufeff0123456789", "あ😀い秘密0123456789", ""]) {
            const masked = applyMask(content, messages);
            assert.strictEqual(masked, Buffer.from(applyMask(Buffer.from(content), messages)).toString());
            assert.strictEqual(masked.length, content.length);
        }
        assert.strictEqual(applyMask("0123456789", messages), "0****56***");
        assert.strictEqual(applyMask("0123456789", []), "0123456789");
    });
    it("masks the value that the lint reports, with and without a byte order mark", async () => {
        for (const bom of ["", "\ufeff"]) {
            const content = `${bom}あ SECRET い\n`;
            const { messages } = await lintSource({
                source: { content, filePath: "/a.txt", ext: ".txt", contentType: "text" },
                options: {
                    config: {
                        rules: [
                            {
                                id: "test",
                                rule: {
                                    messages: { FOUND: { en: () => "found" } },
                                    meta: {
                                        id: "test",
                                        recommended: false,
                                        type: "scanner",
                                        supportedContentTypes: ["text"],
                                    },
                                    create(context) {
                                        const t = context.createTranslator({ FOUND: { en: () => "found" } });
                                        return {
                                            file(source) {
                                                const start = source.content.indexOf("SECRET");
                                                context.report({ message: t("FOUND"), range: [start, start + 6] });
                                            },
                                        };
                                    },
                                },
                            },
                        ],
                    },
                },
            });
            assert.strictEqual(messages.length, 1);
            const expected = `${bom}あ ****** い\n`;
            assert.strictEqual(applyMask(content, messages), expected);
            assert.deepStrictEqual(Buffer.from(applyMask(Buffer.from(content), messages)), Buffer.from(expected));
        }
    });
    it("accepts a view of a part of a larger buffer", () => {
        const view = new TextEncoder().encode("xxあSECRETxx").subarray(2, 11);
        assert.strictEqual(new TextDecoder().decode(applyMask(view, [{ range: [1, 7] }])), "あ******");
    });
    it("keeps the encoding of UTF-16 bytes with a byte order mark", () => {
        const littleEndian = (content: string) => Buffer.from(content, "utf16le");
        const bigEndian = (content: string) => littleEndian(content).swap16();
        // Half of a character at the end
        const rest = Buffer.from([0x61]);
        for (const encode of [littleEndian, bigEndian]) {
            const bytes = Buffer.concat([encode("\ufeff😀\ud83d SECRET 秘密。"), rest]);
            const input = Buffer.from(bytes);
            // The ranges in the decoded content without the byte order mark
            const masked = applyMask(bytes, [{ range: [11, 13] }, { range: [4, 10] }]);
            const expected = Buffer.concat([encode("\ufeff😀\ud83d ****** **。"), rest]);
            assert.deepStrictEqual(Buffer.from(masked), expected);
            assert.deepStrictEqual(bytes, input);
            const maskedAll = Buffer.from(applyMask(bytes, [{ range: [0, 100] }]));
            assert.deepStrictEqual(maskedAll, Buffer.concat([encode(`\ufeff${"*".repeat(14)}`), rest]));
        }
    });
    it("masks the whole surrogate pair in UTF-16 if the range has half of it, as in UTF-8", () => {
        const content = "\ufeffa😀😀b";
        for (const [range, expected] of [
            [[2, 3], "\ufeffa**😀b"],
            [[3, 4], "\ufeffa😀**b"],
            [[2, 4], "\ufeffa****b"],
            [[1, 3], "\ufeffa**😀b"],
        ] as const) {
            const littleEndian = Buffer.from(content, "utf16le");
            const masked = Buffer.from(applyMask(littleEndian, [{ range }]));
            assert.strictEqual(masked.toString("utf16le"), expected);
            const maskedBigEndian = applyMask(Buffer.from(littleEndian).swap16(), [{ range }]);
            assert.deepStrictEqual(Buffer.from(maskedBigEndian).swap16(), masked);
            assert.strictEqual(Buffer.from(applyMask(Buffer.from(content), [{ range }])).toString(), expected);
        }
    });
});
