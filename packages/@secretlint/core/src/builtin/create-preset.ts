import type { SecretLintRuleCreator, SecretLintRulePresetCreator } from "@secretlint/types";

export const createPreset = (
    id: string,
    rules: readonly SecretLintRuleCreator<unknown>[],
): SecretLintRulePresetCreator => {
    return {
        meta: {
            id,
            recommended: true,
            type: "preset",
        },
        rules: [...rules],
        create(context) {
            rules.forEach((rule) => {
                context.registerRule(rule);
            });
        },
    };
};
