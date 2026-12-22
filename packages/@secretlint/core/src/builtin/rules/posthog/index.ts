import type { SecretLintRuleCreator } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export const messages = {
    POSTHOG_PERSONAL_API_KEY: {
        en: (props: { TOKEN: string }) => `found PostHog personal API key: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `PostHogパーソナルAPIキー: ${props.TOKEN} がみつかりました`,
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
        id: "@secretlint/secretlint-rule-posthog",
        recommended: false,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/posthog.md",
        },
    },
    patterns: [
        {
            // PostHog personal API keys: "phx_" + 35 random bytes in base 62, so it is 47 characters or a little different.
            // A project API key ("phc_") is public, so it is not reported.
            // https://posthog.com/docs/api
            // https://github.com/PostHog/posthog/blob/master/posthog/models/utils.py
            pattern: /(?<![\p{L}\p{N}_])phx_[A-Za-z0-9]{43,48}(?![\p{L}\p{N}_])/gu,
            keywords: ["phx_"],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("POSTHOG_PERSONAL_API_KEY", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
    ],
};
