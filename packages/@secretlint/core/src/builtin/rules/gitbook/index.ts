import type { SecretLintRuleCreator } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export const messages = {
    GITBOOK_API_TOKEN: {
        en: (props: { TOKEN: string }) => `found GitBook API token: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `GitBookのAPIトークン: ${props.TOKEN} がみつかりました`,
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
        id: "@secretlint/secretlint-rule-gitbook",
        recommended: false,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/gitbook.md",
        },
    },
    patterns: [
        {
            // GitBook API tokens: "gb_api_" followed by 20 or more alphanumeric characters.
            // https://github.com/GitbookIO/public-docs/blob/cb1d39f00418e2212273144aabb1ed29552f6861/vale/styles/GitBook/Secrets.yml
            pattern: /(?<![\p{Alphabetic}0-9_])gb_api_[A-Za-z0-9]{20,64}(?![A-Za-z0-9_])/gu,
            keywords: ["gb_api_"],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("GITBOOK_API_TOKEN", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
    ],
};
