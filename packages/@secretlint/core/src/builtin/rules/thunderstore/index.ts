import type { SecretLintRuleCreator } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export const messages = {
    THUNDERSTORE_API_TOKEN: {
        en: (props: { TOKEN: string }) => `found Thunderstore service account token: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `Thunderstoreのサービスアカウントのトークン: ${props.TOKEN} がみつかりました`,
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
        id: "@secretlint/secretlint-rule-thunderstore",
        recommended: false,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/thunderstore.md",
        },
    },
    patterns: [
        {
            // Thunderstore service account tokens: "tss_" followed by 36 alphanumeric characters.
            // The last 6 characters are a checksum.
            // https://github.com/thunderstore-io/Thunderstore/blob/19c0473b4bfe34625700ced42c05a7e060375cba/django/thunderstore/account/tokens.py
            pattern: /(?<![\p{Alphabetic}0-9_])tss_[A-Za-z0-9]{36}(?![A-Za-z0-9_])/gu,
            keywords: [{ keyword: "tss_", after: "[A-Za-z0-9]{36,}" }],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("THUNDERSTORE_API_TOKEN", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
    ],
};
