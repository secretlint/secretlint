import type { SecretLintRuleCreator } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export const messages = {
    INFRACOST_API_KEY: {
        en: (props: { TOKEN: string }) => `found Infracost API key: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `InfracostのAPIキー: ${props.TOKEN} がみつかりました`,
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
        id: "@secretlint/secretlint-rule-infracost",
        recommended: false,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/infracost.md",
        },
    },
    patterns: [
        {
            // Infracost API keys: "ico-" followed by 32 alphanumeric characters.
            // The official source has only the prefix. The length is the same as real files in public repositories, and as the pattern of Betterleaks.
            // https://github.com/infracost/ci/blob/3c03f5c52738f5dadd27666b6244bf6a5fb1eb80/README.md
            pattern: /(?<![\p{Alphabetic}0-9_-])ico-[A-Za-z0-9]{32}(?![A-Za-z0-9_-])/gu,
            keywords: [{ keyword: "ico-", after: "[A-Za-z0-9]{32,}" }],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("INFRACOST_API_KEY", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
    ],
};
