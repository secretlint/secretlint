import type { SecretLintRuleCreator } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export const messages = {
    BREVO_API_KEY: {
        en: (props: { TOKEN: string }) => `found Brevo API key: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `BrevoのAPIキー: ${props.TOKEN} がみつかりました`,
    },
    BREVO_SMTP_KEY: {
        en: (props: { TOKEN: string }) => `found Brevo SMTP key: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `BrevoのSMTPキー: ${props.TOKEN} がみつかりました`,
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
        id: "@secretlint/secretlint-rule-brevo",
        recommended: false,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/brevo.md",
        },
    },
    patterns: [
        {
            // Brevo API keys: "xkeysib-" followed by 64 lowercase hexadecimal characters, "-", and 16 alphanumeric characters.
            // The official source has only the prefix. The length is the same as real files in public repositories, and as the pattern of Betterleaks.
            // https://developers.brevo.com/reference/create-an-api-key-for-a-sub-account.md
            pattern: /(?<![\p{Alphabetic}0-9_])xkeysib-[a-f0-9]{64}-[A-Za-z0-9]{16}(?![A-Za-z0-9_-])/gu,
            keywords: ["xkeysib-"],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("BREVO_API_KEY", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
        {
            // Brevo SMTP keys: "xsmtpsib-" followed by 64 lowercase hexadecimal characters, "-", and 16 alphanumeric characters.
            // GitHub secret scanning supports the SMTP keys (sendinblue_smtp_key), but its list has no format. The format is the same as real files in public repositories.
            // https://docs.github.com/en/code-security/reference/secret-security/supported-secret-scanning-patterns
            pattern: /(?<![\p{Alphabetic}0-9_])xsmtpsib-[a-f0-9]{64}-[A-Za-z0-9]{16}(?![A-Za-z0-9_-])/gu,
            keywords: ["xsmtpsib-"],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("BREVO_SMTP_KEY", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
    ],
};
