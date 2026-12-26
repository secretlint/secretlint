import type { SecretLintRuleCreator } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export const messages = {
    NEON_API_KEY: {
        en: (props: { TOKEN: string }) => `found Neon API key: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `Neon APIキー: ${props.TOKEN} がみつかりました`,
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
        id: "@secretlint/secretlint-rule-neon",
        recommended: false,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/neon.md",
        },
    },
    patterns: [
        {
            // Neon API keys: "napi_" + 64 characters.
            // https://neon.com/docs/manage/api-keys
            pattern: /(?<![\p{Alphabetic}0-9_])napi_[a-z0-9]{64}(?![\p{Alphabetic}0-9_])/gu,
            keywords: ["napi_"],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("NEON_API_KEY", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
    ],
};
