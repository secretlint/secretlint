import type { SecretLintRuleCreator } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export const messages = {
    PRIVATE_PACKAGIST_API_SECRET: {
        en: (props: { TOKEN: string }) => `found Private Packagist API secret: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `Private PackagistのAPIシークレット: ${props.TOKEN} がみつかりました`,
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
        id: "@secretlint/secretlint-rule-packagist",
        recommended: false,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/packagist.md",
        },
    },
    patterns: [
        {
            // Private Packagist API secrets: "packagist_acs_" followed by 64 to 96 lowercase hexadecimal characters.
            // The official source has only the prefix. The length has a wide range, and the minimum skips short examples in documents.
            // https://packagist.com/docs/api/api-authentication
            pattern: /(?<![\p{Alphabetic}0-9_])packagist_acs_[a-f0-9]{64,96}(?![A-Za-z0-9_])/gu,
            keywords: ["packagist_acs_"],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("PRIVATE_PACKAGIST_API_SECRET", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
    ],
};
