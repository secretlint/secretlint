import type { SecretLintRuleCreator } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export const messages = {
    OPENROUTER_API_KEY: {
        en: (props: { TOKEN: string }) => `found OpenRouter API key: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `OpenRouter APIキー: ${props.TOKEN} がみつかりました`,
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
        id: "@secretlint/secretlint-rule-openrouter",
        recommended: false,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/openrouter.md",
        },
    },
    patterns: [
        {
            // OpenRouter API keys: "sk-or-v1-" + 64 lowercase hex characters.
            // https://openrouter.ai/docs/api-reference/authentication
            pattern: /(?<![\p{Alphabetic}0-9_])sk-or-v1-[a-f0-9]{64}(?![\p{Alphabetic}0-9_])/gu,
            keywords: ["sk-or-v1-"],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("OPENROUTER_API_KEY", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
    ],
};
