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
        const entropy = "DEQQuEw4iDLZbY8oPGRAJa625WeyLo";
        assert.strictEqual(checksumOf(entropy), "0PBAWv");
        assert.strictEqual(await count(`ghp_${entropy}0PBAWv`), 1);
        assert.strictEqual(await count(`ghp_${entropy}PBAWv0`), 0);
    });
    it("does not report classic tokens whose checksum is invalid", async () => {
        const entropy = "pTcLimRGdyP5a3m4dcnYQCBhNQzdYj";
        assert.strictEqual(checksumOf(entropy), "2CUaNM");
        for (const checksum of ["000000", "2CUaNN", "2cUaNM", "zzzzzz"]) {
            assert.strictEqual(await count(`ghp_${entropy}${checksum}`), 0);
        }
        assert.strictEqual(await count(`ghp_1${entropy.slice(1)}2CUaNM`), 0);
    });
    it("checks the checksum by default", async () => {
        const token = "ghp_pTcLimRGdyP5a3m4dcnYQCBhNQzdYj000000";
        assert.strictEqual(await count(token, {}), 0);
        assert.strictEqual(await count(token, { checkChecksum: true }), 0);
    });
    it("reports tokens with an invalid checksum when checkChecksum is false", async () => {
        assert.strictEqual(await count("ghp_pTcLimRGdyP5a3m4dcnYQCBhNQzdYj000000", { checkChecksum: false }), 1);
    });
    it("does not check the checksum of tokens outside the classic Base62 format", async () => {
        assert.strictEqual(await count("ghp_" + "pTcLim_GdyP5".repeat(3)), 1);
        assert.strictEqual(await count("github_pat_" + "2ac425767f".repeat(8) + "2a"), 1);
    });
    it("applies allows to tokens with a valid checksum", async () => {
        const token = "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";
        assert.strictEqual(await count(token, { allows: [token] }), 0);
    });
});
