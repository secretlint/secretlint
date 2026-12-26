import type { SecretLintRuleCreator } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export const messages = {
    README_API_KEY: {
        en: (props: { TOKEN: string }) => `found ReadMe API key: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `ReadMeのAPIキー: ${props.TOKEN} がみつかりました`,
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
        id: "@secretlint/secretlint-rule-readme",
        recommended: false,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/readme.md",
        },
    },
    patterns: [
        {
            // ReadMe API keys: "rdme_" followed by 70 characters of "[a-z0-9]".
            // The official source has only the prefix. The length is the same as the pattern of Betterleaks.
            // https://docs.readme.com/main/reference/createapikey.md
            pattern: /(?<![\p{Alphabetic}0-9_])rdme_[a-z0-9]{70}(?![A-Za-z0-9_])/gu,
            keywords: ["rdme_"],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("README_API_KEY", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
    ],
};
