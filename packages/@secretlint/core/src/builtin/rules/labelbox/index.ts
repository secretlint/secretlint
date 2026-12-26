import type { SecretLintRuleCreator } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export const messages = {
    LABELBOX_API_KEY: {
        en: (props: { TOKEN: string }) => `found Labelbox API key: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `LabelboxのAPIキー: ${props.TOKEN} がみつかりました`,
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
        id: "@secretlint/secretlint-rule-labelbox",
        recommended: false,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/labelbox.md",
        },
    },
    patterns: [
        {
            // Labelbox API keys: "lbx_" followed by 43 characters of "[A-Za-z0-9_-]".
            // The official source has only the prefix. The length is the same as real files in public repositories, and as the pattern of Betterleaks.
            // https://github.com/Labelbox/labelbox-python/blob/3a96185e4e5a86e243722a1dfe6b801632ca0cda/libs/labelbox/CHANGELOG.md
            pattern: /(?<![\p{Alphabetic}0-9_])lbx_[A-Za-z0-9_-]{43}(?![A-Za-z0-9_-])/gu,
            keywords: [{ keyword: "lbx_", after: "[A-Za-z0-9_-]{43,}" }],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("LABELBOX_API_KEY", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
    ],
};
