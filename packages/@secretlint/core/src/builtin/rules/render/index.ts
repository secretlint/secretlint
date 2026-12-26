import type { SecretLintRuleCreator } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export const messages = {
    RENDER_API_KEY: {
        en: (props: { TOKEN: string }) => `found Render API key: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `RenderのAPIキー: ${props.TOKEN} がみつかりました`,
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
        id: "@secretlint/secretlint-rule-render",
        recommended: false,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/render.md",
        },
    },
    patterns: [
        {
            // Render API keys: "rnd_" followed by 28 alphanumeric characters.
            // The official source has only the prefix. The length is the same as real files in public repositories, and as the pattern of Betterleaks.
            // https://render.com/docs/llms-full.txt
            pattern: /(?<![\p{Alphabetic}0-9_])rnd_[A-Za-z0-9]{28}(?![A-Za-z0-9_])/gu,
            keywords: [{ keyword: "rnd_", after: "[A-Za-z0-9]{28,}" }],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("RENDER_API_KEY", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
    ],
};
