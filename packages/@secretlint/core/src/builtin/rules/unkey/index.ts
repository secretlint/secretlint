import type { SecretLintRuleCreator } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export const messages = {
    UNKEY_ROOT_KEY: {
        en: (props: { TOKEN: string }) => `found Unkey root key: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `Unkeyのルートキー: ${props.TOKEN} がみつかりました`,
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
        id: "@secretlint/secretlint-rule-unkey",
        recommended: false,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/unkey.md",
        },
    },
    patterns: [
        {
            // Unkey root keys: "unkey_" followed by 20 to 32 alphanumeric characters.
            // GitHub secret scanning supports this token, but its list has no format. The format is the same as real files in public repositories, and as the pattern of Betterleaks.
            // https://docs.github.com/en/code-security/reference/secret-security/supported-secret-scanning-patterns
            pattern: /(?<![\p{Alphabetic}0-9_])unkey_[A-Za-z0-9]{20,32}(?![A-Za-z0-9_])/gu,
            keywords: [{ keyword: "unkey_", after: "[A-Za-z0-9]{20,}" }],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("UNKEY_ROOT_KEY", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
    ],
};
