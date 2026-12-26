import type { SecretLintRuleCreator } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export const messages = {
    CEREBRAS_API_KEY: {
        en: (props: { TOKEN: string }) => `found Cerebras API key: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `CerebrasのAPIキー: ${props.TOKEN} がみつかりました`,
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
        id: "@secretlint/secretlint-rule-cerebras",
        recommended: false,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/cerebras.md",
        },
    },
    patterns: [
        {
            // Cerebras API keys: "csk-" followed by 48 characters of "[a-z0-9]".
            // The official source has only the prefix. The length is the same as real files in public repositories, and as the pattern of Betterleaks.
            // https://github.com/Cerebras/vscode-cerebras-chat/blob/e03602fa96f3ddfc8122ea2655bfa39424a5d157/CHANGELOG.md
            pattern: /(?<![\p{Alphabetic}0-9_])csk-[a-z0-9]{48}(?![A-Za-z0-9_-])/gu,
            keywords: [{ keyword: "csk-", after: "[a-z0-9]{48,}" }],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("CEREBRAS_API_KEY", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
    ],
};
