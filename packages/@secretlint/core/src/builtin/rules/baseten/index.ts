import type { SecretLintRuleCreator } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export const messages = {
    BASETEN_API_KEY: {
        en: (props: { TOKEN: string }) => `found Baseten API key: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `BasetenのAPIキー: ${props.TOKEN} がみつかりました`,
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
        id: "@secretlint/secretlint-rule-baseten",
        recommended: false,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/baseten.md",
        },
    },
    patterns: [
        {
            // Baseten API keys: "b10_" followed by 8 alphanumeric characters, ".", and 32 alphanumeric characters.
            // The official document has this regular expression.
            // The keys created before the prefix was introduced do not have it, so the rule does not detect them.
            // https://docs.baseten.co/organization/api-keys
            pattern: /(?<![\p{Alphabetic}0-9_])b10_[A-Za-z0-9]{8}\.[A-Za-z0-9]{32}(?![A-Za-z0-9_])/gu,
            keywords: [{ keyword: "b10_", after: "[A-Za-z0-9.]{41,}" }],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("BASETEN_API_KEY", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
    ],
};
