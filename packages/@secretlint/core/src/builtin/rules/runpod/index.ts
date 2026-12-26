import type { SecretLintRuleCreator } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export const messages = {
    RUNPOD_API_KEY: {
        en: (props: { TOKEN: string }) => `found Runpod API key: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `RunpodのAPIキー: ${props.TOKEN} がみつかりました`,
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
        id: "@secretlint/secretlint-rule-runpod",
        recommended: false,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/runpod.md",
        },
    },
    patterns: [
        {
            // Runpod API keys: "rpa_" followed by 40 characters of "[A-Z0-9]" and 6 alphanumeric characters.
            // The official source has only the prefix. The length is the same as real files in public repositories, and as the pattern of Betterleaks.
            // https://docs.runpod.io/api-reference-v2/openapi.json
            pattern: /(?<![\p{Alphabetic}0-9_])rpa_[A-Z0-9]{40}[A-Za-z0-9]{6}(?![A-Za-z0-9_])/gu,
            keywords: [{ keyword: "rpa_", after: "[A-Za-z0-9]{46,}" }],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("RUNPOD_API_KEY", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
    ],
};
