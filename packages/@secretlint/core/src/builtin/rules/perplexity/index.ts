import type { SecretLintRuleCreator } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export const messages = {
    PERPLEXITY_API_KEY: {
        en: (props: { TOKEN: string }) => `found Perplexity API key: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `Perplexity APIキー: ${props.TOKEN} がみつかりました`,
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
        id: "@secretlint/secretlint-rule-perplexity",
        recommended: false,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/perplexity.md",
        },
    },
    patterns: [
        {
            // Perplexity API keys: "pplx-" + 48 characters.
            // Model names also start with "pplx-", such as "pplx-embed", so the length is fixed.
            // https://docs.github.com/en/code-security/secret-scanning/introduction/supported-secret-scanning-patterns
            pattern: /(?<![\p{Alphabetic}0-9_])pplx-[A-Za-z0-9]{48}(?![A-Za-z0-9_-])/gu,
            keywords: ["pplx-"],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("PERPLEXITY_API_KEY", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
    ],
};
