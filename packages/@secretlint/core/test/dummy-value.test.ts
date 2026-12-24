import assert from "node:assert";
import type { SecretLintCoreConfig, SecretLintRuleCreator } from "@secretlint/types";
import { lintSource } from "../src/index.js";
import { getBuiltinRule, presetCanary } from "../src/builtin/index.js";

const dummyValue = `xai-${"X".repeat(80)}`;
const lint = async (content: string, rule: SecretLintCoreConfig["rules"][number]) => {
    const result = await lintSource({
        source: { content, filePath: "/file.txt", ext: ".txt", contentType: "text" },
        options: { config: { rules: [rule] } },
    });
    return result.messages.map((message) => content.slice(message.range[0], message.range[1]));
};
const builtin = (id: string, options = {}) => {
    return { id, rule: getBuiltinRule(id), options } as SecretLintCoreConfig["rules"][number];
};
const createCustomRule = (id: string): SecretLintRuleCreator => ({
    messages: { TOKEN: { en: "found token" } },
    meta: { id, recommended: false, type: "scanner", supportedContentTypes: ["text"] },
    create(context) {
        return {
            file(source) {
                const index = source.content.indexOf(dummyValue);
                context.report({
                    message: { message: "found token", messageId: "TOKEN" },
                    range: [index, index + dummyValue.length],
                });
            },
        };
    },
});

describe("a dummy value", () => {
    it("is not reported by a built-in rule", async () => {
        assert.deepStrictEqual(await lint(dummyValue, builtin("@secretlint/secretlint-rule-xai")), []);
    });
    it("is not reported by a built-in rule when it is a sequence", async () => {
        const rule = builtin("@secretlint/secretlint-rule-gitlab");
        assert.deepStrictEqual(await lint("glpat-0123456789abcdefghij", rule), []);
        assert.deepStrictEqual(await lint("glpat-2ac425767f931fb683a2", rule), ["glpat-2ac425767f931fb683a2"]);
    });
    it("is not reported by a rule of a preset, and another value on the line is reported", async () => {
        const token = `xai-${"Ab1Cd2Ef3G".repeat(8)}`;
        const preset = { id: presetCanary.meta.id, rule: presetCanary } as SecretLintCoreConfig["rules"][number];
        assert.deepStrictEqual(await lint(`${dummyValue} ${token}`, preset), [token]);
    });
    it("is reported by a pattern that a user writes", async () => {
        const rule = builtin("@secretlint/secretlint-rule-pattern", {
            patterns: [{ name: "xai", patterns: ["/xai-X{80}/"] }],
        });
        assert.deepStrictEqual(await lint(dummyValue, rule), [dummyValue]);
    });
    it("is reported by a custom rule", async () => {
        const rule = { id: "custom", rule: createCustomRule("custom") } as SecretLintCoreConfig["rules"][number];
        assert.deepStrictEqual(await lint(dummyValue, rule), [dummyValue]);
    });
    it("is reported by a rule with create(), because it can report the whole file for another reason", async () => {
        const id = "@secretlint/secretlint-rule-no-dotenv";
        const rule = { id, rule: createCustomRule(id) } as SecretLintCoreConfig["rules"][number];
        assert.deepStrictEqual(await lint(dummyValue, rule), [dummyValue]);
    });
});
