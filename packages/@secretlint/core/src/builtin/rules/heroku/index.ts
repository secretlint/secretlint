import type { SecretLintRuleCreator } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export const messages = {
    HEROKU_API_KEY: {
        en: (props: { TOKEN: string }) => `found Heroku API key: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `Heroku APIキー: ${props.TOKEN} がみつかりました`,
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
        id: "@secretlint/secretlint-rule-heroku",
        recommended: false,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/heroku.md",
        },
    },
    patterns: [
        {
            // Heroku API keys and OAuth access tokens: "HRKU-" + UUID, or "HRKU-AA" + 58 characters in the current form
            // https://devcenter.heroku.com/changelog-items/2842
            // https://docs.github.com/en/code-security/secret-scanning/introduction/supported-secret-scanning-patterns
            pattern:
                /(?<![\p{Alphabetic}0-9_])HRKU-(?:AA[A-Za-z0-9_-]{58}|[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})(?![A-Za-z0-9_-])/gu,
            keywords: ["HRKU-"],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("HEROKU_API_KEY", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
    ],
};
