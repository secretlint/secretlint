import type { SecretLintRuleCreator } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export const messages = {
    IONIC_PERSONAL_ACCESS_TOKEN: {
        en: (props: { TOKEN: string }) => `found Ionic personal access token: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `Ionicの個人用アクセストークン: ${props.TOKEN} がみつかりました`,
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
        id: "@secretlint/secretlint-rule-ionic",
        recommended: false,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/ionic.md",
        },
    },
    patterns: [
        {
            // Ionic personal access tokens: "ion_" followed by 42 alphanumeric characters.
            // The prefix is supported by GitHub secret scanning. The length is the same as the pattern of Betterleaks.
            // https://docs.github.com/en/code-security/reference/secret-security/supported-secret-scanning-patterns
            pattern: /(?<![\p{Alphabetic}0-9_])ion_[A-Za-z0-9]{42}(?![A-Za-z0-9_])/gu,
            keywords: [{ keyword: "ion_", after: "[A-Za-z0-9]{42,}" }],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("IONIC_PERSONAL_ACCESS_TOKEN", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
    ],
};
