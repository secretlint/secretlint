import type { SecretLintRuleCreator } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export const messages = {
    MERGIFY_APPLICATION_KEY: {
        en: (props: { TOKEN: string }) => `found Mergify application key: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `Mergifyのアプリケーションキー: ${props.TOKEN} がみつかりました`,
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
        id: "@secretlint/secretlint-rule-mergify",
        recommended: false,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/mergify.md",
        },
    },
    patterns: [
        {
            // Mergify application keys: "mergify_application_key_" followed by 40 to 200 characters of "[A-Za-z0-9_-]", with a digit or more.
            // The prefix is supported by GitHub secret scanning. The length is the same as the pattern of Betterleaks.
            // https://docs.github.com/en/code-security/reference/secret-security/supported-secret-scanning-patterns
            pattern:
                /(?<![\p{Alphabetic}0-9_])mergify_application_key_(?=[A-Za-z0-9_-]{0,199}\d)[A-Za-z0-9_-]{40,200}(?![A-Za-z0-9_-])/gu,
            keywords: ["mergify_application_key_"],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("MERGIFY_APPLICATION_KEY", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
    ],
};
