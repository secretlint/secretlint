import type { SecretLintRuleCreator } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export const messages = {
    LANGSMITH_API_KEY: {
        en: (props: { TOKEN: string }) => `found LangSmith API key: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `LangSmith APIキー: ${props.TOKEN} がみつかりました`,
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
        id: "@secretlint/secretlint-rule-langsmith",
        recommended: false,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/langsmith.md",
        },
    },
    patterns: [
        {
            // LangSmith API keys: "lsv2_pt_" (personal access token) or "lsv2_sk_" (service key) + 32 hex characters + "_" + 10 hex characters.
            // https://docs.langchain.com/langsmith/administration-overview
            pattern: /(?<![\p{Alphabetic}0-9_])lsv2_(?:pt|sk)_[a-f0-9]{32}_[a-f0-9]{10}(?![\p{Alphabetic}0-9_])/gu,
            keywords: ["lsv2_pt_", "lsv2_sk_"],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("LANGSMITH_API_KEY", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
    ],
};
