import type { SecretLintRuleCreator } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export const messages = {
    XENDIT_SECRET_API_KEY: {
        en: (props: { TOKEN: string }) => `found Xendit secret API key: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `XenditのシークレットAPIキー: ${props.TOKEN} がみつかりました`,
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
        id: "@secretlint/secretlint-rule-xendit",
        recommended: false,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/xendit.md",
        },
    },
    patterns: [
        {
            // Xendit secret API keys: "xnd_production_" followed by 30 to 72 characters of Base64.
            // The scanner of Xendit has 30 to 60 characters. Betterleaks has up to 72 characters.
            // Both also accept "\", but it is not Base64. It is the escape of a quote after the key, so it is not a part of the key.
            // https://github.com/xendit/xendit-api-key-scanner-action/blob/62456ad3ec59f72626cf16f2788ad9147f31a1bd/src/detect.js
            pattern: /(?<![\p{Alphabetic}0-9_])xnd_production_[A-Za-z0-9/=+]{30,72}(?![A-Za-z0-9/=+_-])/gu,
            keywords: ["xnd_production_"],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("XENDIT_SECRET_API_KEY", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
    ],
};
