import type { SecretLintRuleCreator } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export const messages = {
    ADOBE_CLIENT_SECRET: {
        en: (props: { TOKEN: string }) => `found Adobe client secret: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `Adobeのクライアントシークレット: ${props.TOKEN} がみつかりました`,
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
        id: "@secretlint/secretlint-rule-adobe",
        recommended: false,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/adobe.md",
        },
    },
    patterns: [
        {
            // Adobe client secrets: "p8e-" followed by 32 characters of "[A-Za-z0-9_-]".
            // The official source has only the prefix. The length is the same as real files in public repositories, and as the pattern of Betterleaks.
            // https://github.com/AdobeDocs/commerce-extensibility/blob/05403fa4c8083f71f5d548bcde35b2b0e751f510/src/pages/webhooks/api.md
            pattern: /(?<![\p{Alphabetic}0-9_])p8e-[A-Za-z0-9_-]{32}(?![A-Za-z0-9_-])/gu,
            keywords: [{ keyword: "p8e-", after: "[A-Za-z0-9_-]{32,}" }],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("ADOBE_CLIENT_SECRET", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
    ],
};
