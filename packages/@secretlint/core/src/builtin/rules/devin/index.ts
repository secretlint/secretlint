import type { SecretLintRuleCreator } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export const messages = {
    DEVIN_API_KEY: {
        en: (props: { TOKEN: string }) => `found Devin API key: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `DevinのAPIキー: ${props.TOKEN} がみつかりました`,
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
        id: "@secretlint/secretlint-rule-devin",
        recommended: false,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/devin.md",
        },
    },
    patterns: [
        {
            // Devin API keys: "cog_" followed by 52 characters of "[a-z2-7]".
            // The example of the official README has 52 characters.
            // https://github.com/CognitionAI/devin-outpost-k8s/blob/c5909d878d829d4333cd36f3477189126a6fbd8b/README.md
            pattern: /(?<![\p{Alphabetic}0-9_])cog_[a-z2-7]{52}(?![A-Za-z0-9_])/gu,
            keywords: [{ keyword: "cog_", after: "[a-z2-7]{52,}" }],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("DEVIN_API_KEY", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
    ],
};
