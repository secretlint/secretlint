import type { SecretLintRuleCreator } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export const messages = {
    NEW_RELIC_USER_KEY: {
        en: (props: { TOKEN: string }) => `found New Relic user key: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `New Relicのユーザーキー: ${props.TOKEN} がみつかりました`,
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
        id: "@secretlint/secretlint-rule-newrelic",
        recommended: false,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/newrelic.md",
        },
    },
    patterns: [
        {
            // New Relic user keys: "NRAK-" followed by 27 characters of "[A-Z0-9]".
            // https://github.com/newrelic/rusty-hog/blob/9da595ad204f017cff576ffac5bce7f2bed1be2f/README.md
            pattern: /(?<![\p{Alphabetic}0-9_])NRAK-[A-Z0-9]{27}(?![A-Za-z0-9_-])/gu,
            keywords: [{ keyword: "NRAK-", after: "[A-Z0-9]{27,}" }],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("NEW_RELIC_USER_KEY", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
    ],
};
