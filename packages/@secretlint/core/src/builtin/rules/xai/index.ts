import type { SecretLintRuleCreator } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export const messages = {
    XAI_API_KEY: {
        en: (props: { TOKEN: string }) => `found xAI API key: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `xAI APIキー: ${props.TOKEN} がみつかりました`,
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
        id: "@secretlint/secretlint-rule-xai",
        recommended: false,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/xai.md",
        },
    },
    patterns: [
        {
            // xAI API keys: "xai-" + 80 characters.
            // The official source has the prefix, and the length is the one of published keys.
            // https://github.com/xai-org/grok-build/blob/2bdd1d6a6369de0e8c68132ea4539e9abd9e14a8/crates/codegen/xai-grok-secrets/src/sanitizer.rs
            // https://docs.github.com/en/code-security/secret-scanning/introduction/supported-secret-scanning-patterns
            pattern: /(?<![\p{Alphabetic}0-9_])xai-[A-Za-z0-9]{80}(?![A-Za-z0-9_-])/gu,
            keywords: ["xai-"],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("XAI_API_KEY", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
    ],
};
