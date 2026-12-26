import type { SecretLintRuleCreator } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export const messages = {
    MAILERSEND_API_TOKEN: {
        en: (props: { TOKEN: string }) => `found MailerSend API token: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `MailerSendのAPIトークン: ${props.TOKEN} がみつかりました`,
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
        id: "@secretlint/secretlint-rule-mailersend",
        recommended: false,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/mailersend.md",
        },
    },
    patterns: [
        {
            // MailerSend API tokens: "mlsn." followed by 30 to 100 alphanumeric characters.
            // The official source has only the prefix. The length is the same as real files in public repositories, and as the pattern of Betterleaks.
            // https://developers.mailersend.com/llms-full.txt
            pattern: /(?<![\p{Alphabetic}0-9_])mlsn\.[A-Za-z0-9]{30,100}(?![A-Za-z0-9_])/gu,
            keywords: ["mlsn."],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("MAILERSEND_API_TOKEN", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
    ],
};
