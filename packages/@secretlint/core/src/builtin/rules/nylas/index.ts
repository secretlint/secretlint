import type { SecretLintRuleCreator } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export const messages = {
    NYLAS_API_KEY: {
        en: (props: { TOKEN: string }) => `found Nylas API key: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `NylasのAPIキー: ${props.TOKEN} がみつかりました`,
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
        id: "@secretlint/secretlint-rule-nylas",
        recommended: false,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/nylas.md",
        },
    },
    patterns: [
        {
            // Nylas API keys: "nyk_" followed by 67 to 70 characters of "[A-Za-z0-9_-]".
            // The official source has only the prefix. The pattern of Betterleaks has 67 alphanumeric characters.
            // https://developer.nylas.com/llms-full.txt
            pattern: /(?<![\p{Alphabetic}0-9_])nyk_[A-Za-z0-9_-]{67,70}(?![A-Za-z0-9_-])/gu,
            keywords: [{ keyword: "nyk_", after: "[A-Za-z0-9_-]{67,}" }],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("NYLAS_API_KEY", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
    ],
};
