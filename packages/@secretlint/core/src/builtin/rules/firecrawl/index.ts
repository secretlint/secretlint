import type { SecretLintRuleCreator } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export const messages = {
    FIRECRAWL_API_KEY: {
        en: (props: { TOKEN: string }) => `found Firecrawl API key: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `Firecrawl APIキー: ${props.TOKEN} がみつかりました`,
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
        id: "@secretlint/secretlint-rule-firecrawl",
        recommended: false,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/firecrawl.md",
        },
    },
    patterns: [
        {
            // Firecrawl API keys: "fc-" + 32 hex characters.
            // https://docs.firecrawl.dev/introduction
            // "fc-" is short and is a part of CSS class names and so on, so the keyword has a guard.
            pattern: /(?<![\p{Alphabetic}0-9_-])fc-[a-f0-9]{32}(?![A-Za-z0-9_-])/gu,
            keywords: [{ keyword: "fc-", after: "[a-f0-9]{32,}" }],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("FIRECRAWL_API_KEY", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
    ],
};
