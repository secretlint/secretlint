import type { SecretLintRuleCreator } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export const messages = {
    YANDEX_CLOUD_API_KEY: {
        en: (props: { TOKEN: string }) => `found Yandex Cloud API key: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `Yandex CloudのAPIキー: ${props.TOKEN} がみつかりました`,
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
        id: "@secretlint/secretlint-rule-yandex-cloud",
        recommended: false,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/yandex-cloud.md",
        },
    },
    patterns: [
        {
            // Yandex Cloud API keys: "AQVN" followed by 35 to 38 characters of "[A-Za-z0-9_-]".
            // https://github.com/yandex-cloud/docs/blob/e4dce5a395a2afebc633becd900cf479823c0b9c/en/security/operations/search-secrets.md
            pattern: /(?<![\p{Alphabetic}0-9_])AQVN[A-Za-z0-9_-]{35,38}(?![A-Za-z0-9_-])/gu,
            keywords: [{ keyword: "AQVN", after: "[A-Za-z0-9_-]{35,}" }],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("YANDEX_CLOUD_API_KEY", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
    ],
};
