import type { SecretLintRuleCreator } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export const messages = {
    DEFINED_NETWORKING_API_KEY: {
        en: (props: { TOKEN: string }) => `found Defined Networking API key: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `Defined NetworkingのAPIキー: ${props.TOKEN} がみつかりました`,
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
        id: "@secretlint/secretlint-rule-defined-networking",
        recommended: false,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/defined-networking.md",
        },
    },
    patterns: [
        {
            // Defined Networking API keys: "dnkey-" followed by an ID of 26 characters, "-", and 52 characters of "[A-Z0-9]".
            // The prefix is supported by GitHub secret scanning. The length is the same as the pattern of Betterleaks.
            // https://docs.github.com/en/code-security/reference/secret-security/supported-secret-scanning-patterns
            pattern: /(?<![\p{Alphabetic}0-9_])dnkey-[A-Z0-9]{26}-[A-Z0-9]{52}(?![A-Za-z0-9_-])/gu,
            keywords: ["dnkey-"],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("DEFINED_NETWORKING_API_KEY", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
    ],
};
