import type { SecretLintRuleCreator } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export const messages = {
    RESEND_API_KEY: {
        en: (props: { TOKEN: string }) => `found Resend API key: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `Resend APIキー: ${props.TOKEN} がみつかりました`,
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
        id: "@secretlint/secretlint-rule-resend",
        recommended: false,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/resend.md",
        },
    },
    patterns: [
        {
            // Resend API keys: "re_" + 8 characters + "_" + 24 characters.
            // The official document shows only "re_". The tests of the official SDK have keys of this shape.
            // https://resend.com/docs/send-with-nodejs
            // https://github.com/resend/resend-node/blob/79d8fd82dfa58f7c57f7fd8acad9e65117ae24ee/src/api-keys/api-keys.spec.ts
            // "re_" is short and is a part of many identifiers, so the keyword has a guard.
            pattern: /(?<![\p{Alphabetic}0-9_])re_[A-Za-z0-9]{8}_[A-Za-z0-9]{24}(?![\p{Alphabetic}0-9_])/gu,
            keywords: [{ keyword: "re_", after: "[A-Za-z0-9_]{33,}" }],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("RESEND_API_KEY", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
    ],
};
