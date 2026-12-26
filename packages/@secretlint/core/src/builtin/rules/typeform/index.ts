import type { SecretLintRuleCreator } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export const messages = {
    TYPEFORM_PERSONAL_ACCESS_TOKEN: {
        en: (props: { TOKEN: string }) => `found Typeform personal access token: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `Typeformのパーソナルアクセストークン: ${props.TOKEN} がみつかりました`,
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
        id: "@secretlint/secretlint-rule-typeform",
        recommended: false,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/typeform.md",
        },
    },
    patterns: [
        {
            // Typeform personal access tokens: "tfp_" + 40 to 60 characters.
            // The example in the official document has 40 characters, and other published tokens have 59 characters.
            // https://www.typeform.com/developers/get-started/personal-access-token/
            // https://docs.github.com/en/code-security/secret-scanning/introduction/supported-secret-scanning-patterns
            pattern: /(?<![\p{Alphabetic}0-9_])tfp_[A-Za-z0-9_-]{40,60}(?![A-Za-z0-9_-])/gu,
            keywords: ["tfp_"],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("TYPEFORM_PERSONAL_ACCESS_TOKEN", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
    ],
};
