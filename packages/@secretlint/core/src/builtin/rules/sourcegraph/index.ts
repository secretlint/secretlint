import type { SecretLintRuleCreator } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export const messages = {
    SOURCEGRAPH_ACCESS_TOKEN: {
        en: (props: { TOKEN: string }) => `found Sourcegraph access token: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `Sourcegraphのアクセストークン: ${props.TOKEN} がみつかりました`,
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
        id: "@secretlint/secretlint-rule-sourcegraph",
        recommended: false,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/sourcegraph.md",
        },
    },
    patterns: [
        {
            // Sourcegraph access tokens: "sgp_" + an optional instance identifier (16 hex characters or "local") and "_" + 40 hex characters.
            // https://github.com/sourcegraph/src-cli/blob/0c22d33e963ac52f9952fd80b27facfe98cef640/cmd/src/auth_token.go
            // https://docs.github.com/en/code-security/secret-scanning/introduction/supported-secret-scanning-patterns
            pattern:
                /(?<![\p{Alphabetic}0-9_])sgp_(?:(?:[a-fA-F0-9]{16}|local)_)?[a-fA-F0-9]{40}(?![\p{Alphabetic}0-9_])/gu,
            keywords: ["sgp_"],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("SOURCEGRAPH_ACCESS_TOKEN", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
    ],
};
