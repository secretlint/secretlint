import type { SecretLintRuleCreator } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export const messages = {
    CANVA_CLIENT_SECRET: {
        en: (props: { TOKEN: string }) => `found Canva client secret: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `Canvaのクライアントシークレット: ${props.TOKEN} がみつかりました`,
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
        id: "@secretlint/secretlint-rule-canva",
        recommended: false,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/canva.md",
        },
    },
    patterns: [
        {
            // Canva client secrets: "cnvca" followed by 51 characters of "[A-Za-z0-9_-]".
            // The official source has only the prefix. The length is the same as real files in public repositories, and as the pattern of Betterleaks.
            // https://www.canva.dev/docs/apps/rest-apis/reference/authentication/generate-access-token/
            pattern: /(?<![\p{Alphabetic}0-9_])cnvca[A-Za-z0-9_-]{51}(?![A-Za-z0-9_-])/gu,
            keywords: [{ keyword: "cnvca", after: "[A-Za-z0-9_-]{51,}" }],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("CANVA_CLIENT_SECRET", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
    ],
};
