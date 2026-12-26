import type { SecretLintRuleCreator } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export const messages = {
    APIFY_API_TOKEN: {
        en: (props: { TOKEN: string }) => `found Apify API token: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `ApifyのAPIトークン: ${props.TOKEN} がみつかりました`,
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
        id: "@secretlint/secretlint-rule-apify",
        recommended: false,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/apify.md",
        },
    },
    patterns: [
        {
            // Apify API tokens: "apify_api_" followed by 36 alphanumeric characters.
            // https://github.com/apify/apify-mcp-server/blob/f55e411d1496efe60e01338866b402d18da352ab/src/utils/access_key_token_mask.ts
            pattern: /(?<![\p{Alphabetic}0-9_])apify_api_[A-Za-z0-9]{36}(?![A-Za-z0-9_])/gu,
            keywords: ["apify_api_"],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("APIFY_API_TOKEN", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
    ],
};
