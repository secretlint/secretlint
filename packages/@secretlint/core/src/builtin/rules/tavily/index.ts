import type { SecretLintRuleCreator } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export const messages = {
    TAVILY_API_KEY: {
        en: (props: { TOKEN: string }) => `found Tavily API key: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `Tavily APIキー: ${props.TOKEN} がみつかりました`,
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
        id: "@secretlint/secretlint-rule-tavily",
        recommended: false,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/tavily.md",
        },
    },
    patterns: [
        {
            // Tavily API keys: "tvly-" + an optional "dev-" or "prod-" + 32 characters, or 6 characters + "-" + 42 characters in the newer form.
            // https://docs.tavily.com/documentation/quickstart
            // https://docs.github.com/en/code-security/secret-scanning/introduction/supported-secret-scanning-patterns
            pattern:
                /(?<![\p{Alphabetic}0-9_])tvly-(?:(?:dev|prod)-)?(?:[A-Za-z0-9]{32}|[A-Za-z0-9]{5,6}-[A-Za-z0-9]{42})(?![A-Za-z0-9_-])/gu,
            keywords: ["tvly-"],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("TAVILY_API_KEY", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
    ],
};
