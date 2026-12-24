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
    it("masks the whole run of bytes that are not ASCII if the range has a part of it", () => {
        const bytes = Buffer.concat([Buffer.from("a"), invalid, Buffer.from("b")]);
        const masked = Buffer.from(maskBytes(bytes, [{ range: [2, 3] }]));
        assert.strictEqual(masked.toString(), `a${"*".repeat(invalid.length)}b`);
    });
    it("returns the same bytes without messages, and does not change the input", () => {
        const input = Buffer.from(invalid);
        assert.deepStrictEqual(Buffer.from(maskBytes(input, [])), invalid);
        maskBytes(input, [{ range: [0, 100] }]);
        assert.deepStrictEqual(input, invalid);
    });
});
