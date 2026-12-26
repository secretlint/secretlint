import type { SecretLintRuleCreator } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export const messages = {
    LLAMACLOUD_API_KEY: {
        en: (props: { TOKEN: string }) => `found LlamaCloud API key: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `LlamaCloudのAPIキー: ${props.TOKEN} がみつかりました`,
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
        id: "@secretlint/secretlint-rule-llamacloud",
        recommended: false,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/llamacloud.md",
        },
    },
    patterns: [
        {
            // LlamaCloud API keys: "llx-" followed by 44 to 52 alphanumeric characters.
            // The official source has only the prefix. The length is the same as real files in public repositories, and as the pattern of Betterleaks.
            // https://github.com/run-llama/llama_index/blob/84453fa82764fb8053e4ab9e32d68be486f1230d/docs/src/content/docs/framework/understanding/rag/loading/llamacloud.md
            pattern: /(?<![\p{Alphabetic}0-9_])llx-[A-Za-z0-9]{44,52}(?![A-Za-z0-9_-])/gu,
            keywords: [{ keyword: "llx-", after: "[A-Za-z0-9]{44,}" }],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("LLAMACLOUD_API_KEY", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
    ],
};
