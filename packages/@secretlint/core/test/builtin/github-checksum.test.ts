import assert from "node:assert";
import { crc32 } from "node:zlib";
import { lintSource } from "../../src/index.js";
import { creator as rule, type Options } from "../../src/builtin/rules/github/index.js";

const BASE62 = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
// An independent oracle: node:zlib computes the CRC32, and the checksum is left-padded to six Base62 characters.
const checksumOf = (entropy: string): string => {
    let value = crc32(entropy);
    let encoded = "";
    for (let i = 0; i < 6; i++) {
        encoded = BASE62[value % 62] + encoded;
        value = Math.floor(value / 62);
    }
    return encoded;
};
const randomEntropy = (): string => {
    let entropy = "";
    for (let i = 0; i < 30; i++) {
        entropy += BASE62[Math.floor(Math.random() * 62)];
    }
    return entropy;
};
const count = async (content: string, options: Options = {}): Promise<number> => {
    const result = await lintSource({
        source: { filePath: "/test.txt", content, contentType: "text" },
        options: { config: { rules: [{ id: rule.meta.id, rule, options }] } },
    });
    return result.messages.length;
};

describe("github: checksum", () => {
    it("reports classic tokens whose checksum is valid, for every prefix", async () => {
        for (const prefix of ["ghp", "gho", "ghu", "ghs", "ghr"]) {
            for (let i = 0; i < 20; i++) {
                const entropy = randomEntropy();
                assert.strictEqual(await count(`${prefix}_${entropy}${checksumOf(entropy)}`), 1);
            }
        }
    });
    it("keeps the leading zeros of a checksum", async () => {
        const entropy = "A".repeat(30);
        assert.strictEqual(checksumOf(entropy), "0uCPlr");
        assert.strictEqual(await count(`ghp_${entropy}0uCPlr`), 1);
        assert.strictEqual(await count(`ghp_${entropy}uCPlr0`), 0);
    });
    it("does not report classic tokens whose checksum is invalid", async () => {
        const entropy = "0".repeat(30);
        assert.strictEqual(checksumOf(entropy), "2C8GjS");
        for (const checksum of ["000000", "2C8GjT", "2c8GjS", "zzzzzz"]) {
            assert.strictEqual(await count(`ghp_${entropy}${checksum}`), 0);
        }
        assert.strictEqual(await count(`ghp_1${entropy.slice(1)}2C8GjS`), 0);
    });
    it("checks the checksum by default", async () => {
        const token = "ghp_" + "0".repeat(36);
        assert.strictEqual(await count(token, {}), 0);
        assert.strictEqual(await count(token, { checkChecksum: true }), 0);
    });
    it("reports tokens with an invalid checksum when checkChecksum is false", async () => {
        assert.strictEqual(await count("ghp_" + "0".repeat(36), { checkChecksum: false }), 1);
    });
    it("does not check the checksum of tokens outside the classic Base62 format", async () => {
        assert.strictEqual(await count("ghp_" + "_".repeat(36)), 1);
        assert.strictEqual(await count("github_pat_" + "0".repeat(82)), 1);
    });
    it("applies allows to tokens with a valid checksum", async () => {
        const token = "ghp_" + "0".repeat(30) + "2C8GjS";
        assert.strictEqual(await count(token, { allows: [token] }), 0);
    });
});
