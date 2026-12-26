import type { SecretLintRuleCreator } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export const messages = {
    PADDLE_API_KEY: {
        en: (props: { TOKEN: string }) => `found Paddle API key: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `Paddle APIキー: ${props.TOKEN} がみつかりました`,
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
        id: "@secretlint/secretlint-rule-paddle",
        recommended: false,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/paddle.md",
        },
    },
    patterns: [
        {
            // Paddle API keys: "pdl_live_apikey_" or "pdl_sdbx_apikey_" + 26 characters + "_" + 22 characters + "_" + 3 characters.
            // https://developer.paddle.com/api-reference/about/api-keys
            pattern:
                /(?<![\p{Alphabetic}0-9_])pdl_(?:live|sdbx)_apikey_[a-z0-9]{26}_[A-Za-z0-9]{22}_[A-Za-z0-9]{3}(?![\p{Alphabetic}0-9_])/gu,
            keywords: ["pdl_live_apikey_", "pdl_sdbx_apikey_"],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("PADDLE_API_KEY", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
    ],
};
