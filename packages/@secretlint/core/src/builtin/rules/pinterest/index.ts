import type { SecretLintRuleCreator } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export const messages = {
    PINTEREST_ACCESS_TOKEN: {
        en: (props: { TOKEN: string }) => `found Pinterest access token: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `Pinterestのアクセストークン: ${props.TOKEN} がみつかりました`,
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
        id: "@secretlint/secretlint-rule-pinterest",
        recommended: false,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/pinterest.md",
        },
    },
    patterns: [
        {
            // Pinterest access tokens: "pina_" followed by 20 to 200 characters of "[A-Za-z0-9_-]", with a digit or more.
            // The official source has only the prefix. The length is the same as real files in public repositories, and as the pattern of Betterleaks.
            // https://github.com/pinterest/api-quickstart/blob/592b4bacd85e5bb483bef2e2145aa841ae37ac5a/python/tests/src/test_access_token.py
            pattern: /(?<![\p{Alphabetic}0-9_])pina_(?=[A-Za-z0-9_-]{0,199}\d)[A-Za-z0-9_-]{20,200}(?![A-Za-z0-9_-])/gu,
            keywords: [{ keyword: "pina_", after: "[A-Za-z0-9_-]{20,}" }],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("PINTEREST_ACCESS_TOKEN", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
    ],
};
