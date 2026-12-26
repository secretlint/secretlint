import type { SecretLintRuleCreator } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export const messages = {
    BROWSERBASE_API_KEY: {
        en: (props: { TOKEN: string }) => `found Browserbase API key: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `BrowserbaseのAPIキー: ${props.TOKEN} がみつかりました`,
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
        id: "@secretlint/secretlint-rule-browserbase",
        recommended: false,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/browserbase.md",
        },
    },
    patterns: [
        {
            // Browserbase API keys: "bb_live_" followed by 20 to 64 characters of "[A-Za-z0-9_-]", with a digit or more.
            // The official source has only the prefix. The length has a wide range, and the minimum skips short examples in documents.
            // https://docs.browserbase.com/integrations/vercel/agent-browser/quickstart
            pattern:
                /(?<![\p{Alphabetic}0-9_])bb_live_(?=[A-Za-z0-9_-]{0,63}\d)[A-Za-z0-9_-]{20,64}(?![A-Za-z0-9_-])/gu,
            keywords: ["bb_live_"],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("BROWSERBASE_API_KEY", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
    ],
};
