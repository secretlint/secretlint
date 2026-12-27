import assert from "node:assert";
import { normalizeKeyword } from "../../src/helper/normalize-keyword.js";

describe("normalizeKeyword", () => {
    it("lower-cases only ASCII letters", () => {
        assert.strictEqual(normalizeKeyword("SG."), "sg.");
        assert.strictEqual(normalizeKeyword("API秘密É"), "api秘密É");
        // String#toLowerCase changes the Kelvin sign to "k", and "İ" to two characters
        assert.strictEqual(normalizeKeyword("\u212AEY"), "\u212Aey");
        assert.strictEqual(normalizeKeyword("\u0130"), "\u0130");
    });
    it("rejects a keyword that the bytes and the string can not have in the same way", () => {
        for (const keyword of ["", 1, undefined, "\ud83d", "a\udd11", "a\ufffdb"]) {
            assert.strictEqual(normalizeKeyword(keyword), undefined, JSON.stringify(keyword));
        }
        assert.strictEqual(normalizeKeyword("🔑"), "🔑");
    });
});
