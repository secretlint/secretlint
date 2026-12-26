import type { SecretLintRuleCreator } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export const messages = {
    AIKIDO_CI_TOKEN: {
        en: (props: { TOKEN: string }) => `found Aikido CI token: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `AikidoのCIトークン: ${props.TOKEN} がみつかりました`,
    },
    AIKIDO_CLIENT_SECRET: {
        en: (props: { TOKEN: string }) => `found Aikido client secret: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `Aikidoのクライアントシークレット: ${props.TOKEN} がみつかりました`,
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
        id: "@secretlint/secretlint-rule-aikido",
        recommended: false,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/aikido.md",
        },
    },
    patterns: [
        {
            // Aikido CI tokens: "AIK_CI_", "AIK_CI_US_", or "AIK_CI_ME_" followed by 64 alphanumeric characters.
            // https://github.com/AikidoSec/ci-api-client/blob/54dfca0b35764492cdecb93cca5174021a6d5bce/src/commands/apiKey.ts
            pattern: /(?<![\p{Alphabetic}0-9_])AIK_CI_(?:(?:US|ME)_)?[A-Za-z0-9]{64}(?![A-Za-z0-9_])/gu,
            keywords: ["AIK_CI_"],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("AIKIDO_CI_TOKEN", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
        {
            // Aikido client secrets: "AIK_SECRET_" followed by 64 alphanumeric characters.
            // The format is the same as the pattern of Betterleaks.
            // https://github.com/betterleaks/betterleaks/blob/39d5bdcf34db54e944facac5cf6e8b03db5e2b99/config/betterleaks.toml
            pattern: /(?<![\p{Alphabetic}0-9_])AIK_SECRET_[A-Za-z0-9]{64}(?![A-Za-z0-9_])/gu,
            keywords: ["AIK_SECRET_"],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("AIKIDO_CLIENT_SECRET", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
    ],
};
