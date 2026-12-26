import type { SecretLintRuleCreator } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export const messages = {
    DUFFEL_ACCESS_TOKEN: {
        en: (props: { TOKEN: string }) => `found Duffel access token: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `Duffelのアクセストークン: ${props.TOKEN} がみつかりました`,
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
        id: "@secretlint/secretlint-rule-duffel",
        recommended: false,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/duffel.md",
        },
    },
    patterns: [
        {
            // Duffel access tokens: "duffel_live_" or "duffel_test_" followed by 43 characters of "[A-Za-z0-9_-]".
            // The official source has only the prefix. The length is the same as real files in public repositories, and as the pattern of Betterleaks.
            // https://duffel.com/docs/api/overview/test-mode
            pattern: /(?<![\p{Alphabetic}0-9_])duffel_(?:test|live)_[A-Za-z0-9_-]{43}(?![A-Za-z0-9_-])/gu,
            keywords: ["duffel_test_", "duffel_live_"],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("DUFFEL_ACCESS_TOKEN", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
    ],
};
