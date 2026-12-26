import type { SecretLintRuleCreator } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export const messages = {
    TOGETHER_API_KEY: {
        en: (props: { TOKEN: string }) => `found Together AI API key: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `Together AIのAPIキー: ${props.TOKEN} がみつかりました`,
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
        id: "@secretlint/secretlint-rule-together",
        recommended: false,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/together.md",
        },
    },
    patterns: [
        {
            // Together AI API keys: "tgo_v1_" (organization) or "tgp_v1_" (project) + 43 characters.
            // https://docs.together.ai/docs/api-keys-authentication
            pattern: /(?<![\p{Alphabetic}0-9_])tg[op]_v1_[A-Za-z0-9_-]{43}(?![A-Za-z0-9_-])/gu,
            keywords: ["tgo_v1_", "tgp_v1_"],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("TOGETHER_API_KEY", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
    ],
};
