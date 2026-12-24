import assert from "node:assert";
import { hasLongRunOfCharacter } from "../../src/helper/repeated-character.js";

describe("hasLongRunOfCharacter", () => {
    it.each([
        ["a prefix and one character", `xai-${"X".repeat(80)}`],
        ["the shortest run", `glpat-${"x".repeat(16)}`],
        ["a run that has hyphens", "sk-lf-xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"],
        ["a run in the last part of a URL", `https://hooks.slack.com/services/T00000000/B00000000/${"X".repeat(24)}`],
    ])("returns true for %s", (_, value) => {
        assert.strictEqual(hasLongRunOfCharacter(value), true);
    });
    it.each([
        ["an empty value", ""],
        ["a run that is too short", `glpat-${"x".repeat(15)}abcde`],
        ["a random value", "glpat-2ac425767f931fb683a2"],
        [
            "a URL that has a run in the host and a password",
            `postgres://app:2ac425767f931fb6@db.${"x".repeat(20)}.example.com/app`,
        ],
        ["a sequence", "glpat-0123456789abcdefghij"],
        ["a long value that has a run in a small part of it", `${"MIIEvQIBADAN".repeat(20)}${"A".repeat(16)}`],
    ])("returns false for %s", (_, value) => {
        assert.strictEqual(hasLongRunOfCharacter(value), false);
    });
});
