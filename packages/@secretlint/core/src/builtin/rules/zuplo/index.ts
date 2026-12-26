import type { SecretLintRuleCreator } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export const messages = {
    ZUPLO_API_KEY: {
        en: (props: { TOKEN: string }) => `found Zuplo API key: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `ZuploのAPIキー: ${props.TOKEN} がみつかりました`,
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
        id: "@secretlint/secretlint-rule-zuplo",
        recommended: false,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/zuplo.md",
        },
    },
    patterns: [
        {
            // Zuplo API keys: "zpka_" followed by 32 characters of "[a-z0-9]", "_", and a checksum of 8 lowercase hexadecimal characters.
            // The official source has only the prefix. The length is the same as real files in public repositories, and as the pattern of Betterleaks.
            // https://zuplo.com/api-key-management.md
            pattern: /(?<![\p{Alphabetic}0-9_])zpka_[a-z0-9]{32}_[a-f0-9]{8}(?![A-Za-z0-9_])/gu,
            keywords: ["zpka_"],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("ZUPLO_API_KEY", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
    ],
};
