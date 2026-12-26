import type { SecretLintRuleCreator } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export const messages = {
    LAUNCHDARKLY_KEY: {
        en: (props: { TOKEN: string }) => `found LaunchDarkly key: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `LaunchDarklyのキー: ${props.TOKEN} がみつかりました`,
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
        id: "@secretlint/secretlint-rule-launchdarkly",
        recommended: false,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/launchdarkly.md",
        },
    },
    patterns: [
        {
            // LaunchDarkly keys: "api-" (access token) or "sdk-" (server-side SDK key) followed by a UUID (version 4).
            // The official source has only the prefix. The length is the same as real files in public repositories, and as the pattern of TruffleHog.
            // https://github.com/launchdarkly/ld-find-code-refs/blob/ce52200bffc00b9be27f257694f6fc274c56da5b/options/options.go
            pattern:
                /(?<![\p{Alphabetic}0-9_-])(?:api|sdk)-[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}(?![A-Za-z0-9_-])/gu,
            keywords: [
                { keyword: "api-", after: "[a-f0-9-]{36,}" },
                { keyword: "sdk-", after: "[a-f0-9-]{36,}" },
            ],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("LAUNCHDARKLY_KEY", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
    ],
};
