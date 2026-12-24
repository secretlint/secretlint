import assert from "node:assert";
import { describe, it } from "vitest";
import { maskBytes } from "../src/mask-bytes.js";

const mask = (bytes: Buffer, secret: string) => {
    const content = bytes.toString().replace(/^\ufeff/, "");
    const start = content.indexOf(secret);
    return Buffer.from(maskBytes(bytes, [{ range: [start, start + secret.length] }]));
};
describe("maskBytes", () => {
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
        const expected = Buffer.concat([Buffer.from("😀******。"), invalid]);
        assert.deepStrictEqual(mask(bytes, "秘密"), expected);
    });
    it("masks the whole run of invalid bytes if the range has a part of it", () => {
        const bytes = Buffer.concat([Buffer.from("あ"), Buffer.from([0x83, 0xff, 0xf0, 0x9f]), Buffer.from("い")]);
        const masked = Buffer.from(maskBytes(bytes, [{ range: [1, 2] }]));
        assert.strictEqual(masked.toString(), "あ****い");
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
        assert.deepStrictEqual(Buffer.from(maskBytes(input, [])), invalid);
        maskBytes(input, [{ range: [0, 100] }]);
        assert.deepStrictEqual(input, invalid);
    });
});
