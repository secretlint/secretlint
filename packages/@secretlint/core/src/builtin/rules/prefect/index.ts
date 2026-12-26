import type { SecretLintRuleCreator } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export const messages = {
    PREFECT_API_KEY: {
        en: (props: { TOKEN: string }) => `found Prefect API key: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `PrefectのAPIキー: ${props.TOKEN} がみつかりました`,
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
        id: "@secretlint/secretlint-rule-prefect",
        recommended: false,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/prefect.md",
        },
    },
    patterns: [
        {
            // Prefect API keys: "pnu_" (user) or "pnb_" (service account) followed by 36 alphanumeric characters.
            // The official source has only the prefix. The length is the same as real files in public repositories, and as the pattern of Betterleaks.
            // https://github.com/PrefectHQ/prefect/blob/07bc6a2475faab33cf21a4a7b02629baba45b300/src/prefect/cli/cloud/__init__.py
            pattern: /(?<![\p{Alphabetic}0-9_])pn[ub]_[A-Za-z0-9]{36}(?![A-Za-z0-9_])/gu,
            keywords: [
                { keyword: "pnu_", after: "[A-Za-z0-9]{36,}" },
                { keyword: "pnb_", after: "[A-Za-z0-9]{36,}" },
            ],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("PREFECT_API_KEY", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
    ],
};
