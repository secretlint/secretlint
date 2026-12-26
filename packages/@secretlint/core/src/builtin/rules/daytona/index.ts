import type { SecretLintRuleCreator } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export const messages = {
    DAYTONA_API_KEY: {
        en: (props: { TOKEN: string }) => `found Daytona API key: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `DaytonaのAPIキー: ${props.TOKEN} がみつかりました`,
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
        id: "@secretlint/secretlint-rule-daytona",
        recommended: false,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/daytona.md",
        },
    },
    patterns: [
        {
            // Daytona API keys: "dtn_" followed by 64 lowercase hexadecimal characters.
            // The official source has only the prefix. The length is the same as real files in public repositories, and as the pattern of Betterleaks.
            // https://www.daytona.io/docs/llms-full.txt
            pattern: /(?<![\p{Alphabetic}0-9_])dtn_[a-f0-9]{64}(?![A-Za-z0-9_])/gu,
            keywords: [{ keyword: "dtn_", after: "[a-f0-9]{64,}" }],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("DAYTONA_API_KEY", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
    ],
};
