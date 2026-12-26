import type { SecretLintRuleCreator } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export const messages = {
    E2B_API_KEY: {
        en: (props: { TOKEN: string }) => `found E2B API key: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `E2BのAPIキー: ${props.TOKEN} がみつかりました`,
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
        id: "@secretlint/secretlint-rule-e2b",
        recommended: false,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/e2b.md",
        },
    },
    patterns: [
        {
            // E2B API keys: "e2b_" followed by 40 lowercase hexadecimal characters.
            // The official source has only the prefix. The length is the same as real files in public repositories, and as the pattern of Betterleaks.
            // https://github.com/e2b-dev/E2B/blob/3b5bddd7d9c47439c782a8e32d32eaf6b977c5d4/packages/desktop-python/e2b_desktop/client.py
            pattern: /(?<![\p{Alphabetic}0-9_])e2b_[a-f0-9]{40}(?![A-Za-z0-9_])/gu,
            keywords: [{ keyword: "e2b_", after: "[a-f0-9]{40,}" }],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("E2B_API_KEY", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
    ],
};
