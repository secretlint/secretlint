import type { SecretLintRuleCreator } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export const messages = {
    BITBUCKET_DATA_CENTER_HTTP_ACCESS_TOKEN: {
        en: (props: { TOKEN: string }) => `found Bitbucket Data Center HTTP access token: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) =>
            `Bitbucket Data CenterのHTTPアクセストークン: ${props.TOKEN} がみつかりました`,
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
        id: "@secretlint/secretlint-rule-bitbucket-data-center",
        recommended: false,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/bitbucket-data-center.md",
        },
    },
    patterns: [
        {
            // Bitbucket Data Center HTTP access tokens: "BBDC-" followed by 40 to 50 characters of "[A-Za-z0-9+/@_-]".
            // GitHub secret scanning supports this token, but its list has no format. The format is the same as real files in public repositories, and as the pattern of TruffleHog.
            // https://docs.github.com/en/code-security/reference/secret-security/supported-secret-scanning-patterns
            pattern: /(?<![\p{Alphabetic}0-9_])BBDC-[A-Za-z0-9+/@_-]{40,50}(?![A-Za-z0-9+/@_-])/gu,
            keywords: ["BBDC-"],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("BITBUCKET_DATA_CENTER_HTTP_ACCESS_TOKEN", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
    ],
};
