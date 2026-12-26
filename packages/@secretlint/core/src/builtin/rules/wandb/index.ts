import type { SecretLintRuleCreator } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export const messages = {
    WANDB_API_KEY: {
        en: (props: { TOKEN: string }) => `found Weights & Biases API key: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `Weights & BiasesのAPIキー: ${props.TOKEN} がみつかりました`,
    },
};

export type Options = {
    /**
     * Define allow pattern written by RegExp-like strings
     * See https://github.com/textlint/regexp-string-matcher#regexp-like-string
     **/
    allows?: string[];
};

export const creator: SecretLintRuleCreator<Options> = {
    messages,
    meta: {
        id: "@secretlint/secretlint-rule-wandb",
        recommended: false,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/wandb.md",
        },
    },
    patterns: [
        {
            // Weights & Biases API keys: "wandb_v1_" followed by 77 or 78 characters of "[A-Za-z0-9_]".
            // The older keys are 40 hexadecimal characters without a prefix, so the rule does not detect them.
            // https://docs.wandb.ai/support/models/articles/why-does-my-api-key-fail-with-must-be-40-characters.md
            pattern: /(?<![\p{Alphabetic}0-9_])wandb_v1_[A-Za-z0-9_]{77,78}(?![A-Za-z0-9_])/gu,
            keywords: ["wandb_v1_"],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("WANDB_API_KEY", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
    ],
};
