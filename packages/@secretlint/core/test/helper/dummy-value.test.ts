import assert from "node:assert";
import { isDummyValue } from "../../src/helper/dummy-value.js";

describe("isDummyValue", () => {
    it.each([
        ["a prefix and one character", `xai-${"X".repeat(80)}`],
        ["the shortest run", `glpat-${"x".repeat(16)}`],
        ["a run that has hyphens", "sk-lf-xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"],
        ["digits and letters in order", "glpat-0123456789abcdefghij"],
        ["the shortest sequence", "glpat-abcdefghijklmnop"],
        ["digits that start again after 9", "glpat-12345678901234567890"],
        ["hexadecimal digits that start again after f", "0123456789abcdef0123456789abcdef"],
        ["hexadecimal digits that start again with 1", `xai-${"1234567890abcdef".repeat(5)}`],
        ["letters that start again after z", "npm_uvwxyzabcdefghijklmnopqrstuvwxyz0123"],
        ["a sequence that changes the case", "glpat-aBcDeFgHiJkLmNoPqRsT"],
        ["a sequence that repeats each character", "glpat-aabbccddeeffgghhiijj"],
        ["a sequence that has hyphens", "sk-lf-12345678-90ab-cdef-1234-567890abcdef"],
        ["a run in the last part of a URL", `https://hooks.slack.com/services/T00000000/B00000000/${"X".repeat(24)}`],
    ])("returns true for %s", (_, value) => {
        assert.strictEqual(isDummyValue(value), true);
    });
    it.each([
        ["an empty value", ""],
        ["a run that is too short", `glpat-${"x".repeat(15)}abcde`],
        ["a random value", "glpat-2ac425767f931fb683a2"],
        [
            "a URL that has a run in the host and a password",
            `postgres://app:2ac425767f931fb6@db.${"x".repeat(20)}.example.com/app`,
        ],
        ["a sequence that is too short", "glpat-0123456789abcde931fb"],
        ["a descending sequence", "glpat-zyxwvutsrqponmlkjihg"],
        ["characters that are next to each other only in the character code", "()*+,-./0:;<=>?@[\\]^_`{|}~"],
        ["a long value that has a run in a small part of it", `${"MIIEvQIBADAN".repeat(20)}${"A".repeat(16)}`],
    ])("returns false for %s", (_, value) => {
        assert.strictEqual(isDummyValue(value), false);
    });
});
