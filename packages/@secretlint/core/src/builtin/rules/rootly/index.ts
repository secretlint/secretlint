import type { SecretLintRuleCreator } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export const messages = {
    ROOTLY_API_KEY: {
        en: (props: { TOKEN: string }) => `found Rootly API key: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `RootlyのAPIキー: ${props.TOKEN} がみつかりました`,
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
        id: "@secretlint/secretlint-rule-rootly",
        recommended: false,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/rootly.md",
        },
    },
    patterns: [
        {
            // Rootly API keys: "rootly_" followed by 64 lowercase hexadecimal characters.
            // The official source has only the prefix. The length is the same as the pattern of Betterleaks.
            // https://github.com/rootlyhq/rootly-mcp-server/blob/ce21c9391aa95c84e2f58beac5cf481d2d0c6e6c/src/rootly_mcp_server/utils.py
            pattern: /(?<![\p{Alphabetic}0-9_])rootly_[a-f0-9]{64}(?![A-Za-z0-9_])/gu,
            keywords: ["rootly_"],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("ROOTLY_API_KEY", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
    ],
};
