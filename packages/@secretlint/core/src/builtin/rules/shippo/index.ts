import type { SecretLintRuleCreator } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export const messages = {
    SHIPPO_API_KEY: {
        en: (props: { TOKEN: string }) => `found Shippo API key: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `Shippo APIキー: ${props.TOKEN} がみつかりました`,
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
        id: "@secretlint/secretlint-rule-shippo",
        recommended: false,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/shippo.md",
        },
    },
    patterns: [
        {
            // Shippo API keys: "shippo_live_" or "shippo_test_" + 40 hex characters.
            // https://docs.goshippo.com/docs/guides_general/authentication/
            // https://docs.github.com/en/code-security/secret-scanning/introduction/supported-secret-scanning-patterns
            pattern: /(?<![\p{Alphabetic}0-9_])shippo_(?:live|test)_[a-f0-9]{40}(?![\p{Alphabetic}0-9_])/gu,
            keywords: ["shippo_live_", "shippo_test_"],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("SHIPPO_API_KEY", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
    ],
};
