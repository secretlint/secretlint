import type { SecretLintRuleCreator } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export const messages = {
    ATLASSIAN_API_TOKEN: {
        en: (props: { TOKEN: string }) => `found Atlassian API token: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `AtlassianのAPIトークン: ${props.TOKEN} がみつかりました`,
    },
    BITBUCKET_ACCESS_TOKEN: {
        en: (props: { TOKEN: string }) => `found Bitbucket access token: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `Bitbucketのアクセストークン: ${props.TOKEN} がみつかりました`,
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
        id: "@secretlint/secretlint-rule-atlassian",
        recommended: false,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/atlassian.md",
        },
    },
    patterns: [
        {
            // Atlassian API tokens (Jira, Confluence, Bitbucket): "ATATT3" + base64url characters + "=" + 8 uppercase hex characters
            // Atlassian does not document the format. The published tokens have 192 characters.
            // https://support.atlassian.com/atlassian-account/docs/manage-api-tokens-for-your-atlassian-account/
            // https://docs.github.com/en/code-security/secret-scanning/introduction/supported-secret-scanning-patterns
            pattern: /(?<![\p{Alphabetic}0-9_])ATATT3[A-Za-z0-9_-]{100,250}=[A-F0-9]{8}(?![\p{Alphabetic}0-9_])/gu,
            keywords: ["ATATT3"],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("ATLASSIAN_API_TOKEN", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
        {
            // Bitbucket Cloud access tokens of a repository, a project, or a workspace: "ATCTT3" + the same shape as the above
            // https://support.atlassian.com/bitbucket-cloud/docs/access-tokens/
            pattern: /(?<![\p{Alphabetic}0-9_])ATCTT3[A-Za-z0-9_-]{100,250}=[A-F0-9]{8}(?![\p{Alphabetic}0-9_])/gu,
            keywords: ["ATCTT3"],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("BITBUCKET_ACCESS_TOKEN", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
    ],
};
