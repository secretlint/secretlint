import type { SecretLintRuleCreator } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export const messages = {
    EASYPOST_API_KEY: {
        en: (props: { TOKEN: string }) => `found EasyPost API key: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `EasyPostのAPIキー: ${props.TOKEN} がみつかりました`,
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
        id: "@secretlint/secretlint-rule-easypost",
        recommended: false,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/easypost.md",
        },
    },
    patterns: [
        {
            // EasyPost API keys: "EZAK" (production) or "EZTK" (test) followed by 54 alphanumeric characters.
            // GitHub secret scanning supports this token, but its list has no format. The format is the same as real files in public repositories, and as the pattern of Betterleaks.
            // https://docs.github.com/en/code-security/reference/secret-security/supported-secret-scanning-patterns
            pattern: /(?<![\p{Alphabetic}0-9_])EZ[AT]K[A-Za-z0-9]{54}(?![A-Za-z0-9_])/gu,
            keywords: [
                { keyword: "EZAK", after: "[A-Za-z0-9]{54,}" },
                { keyword: "EZTK", after: "[A-Za-z0-9]{54,}" },
            ],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("EASYPOST_API_KEY", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
    ],
};
