import type { SecretLintRuleCreator } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export const messages = {
    CONTENTFUL_PERSONAL_ACCESS_TOKEN: {
        en: (props: { TOKEN: string }) => `found Contentful personal access token: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `Contentfulの個人用アクセストークン: ${props.TOKEN} がみつかりました`,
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
        id: "@secretlint/secretlint-rule-contentful",
        recommended: false,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/contentful.md",
        },
    },
    patterns: [
        {
            // Contentful personal access tokens: "CFPAT-" followed by 43 to 46 characters of "[A-Za-z0-9_-]", or 64 lowercase hexadecimal characters.
            // The official source has only the prefix. The lengths are the same as real files in public repositories, and a redacted token in the tests of Contentful has 46 characters.
            // https://github.com/contentful/contentful-migration/blob/4f60702b1063d0ae84a1743ff32edb870b840a1d/CONTRIBUTING.md
            pattern: /(?<![\p{Alphabetic}0-9_])CFPAT-(?:[a-f0-9]{64}|[A-Za-z0-9_-]{43,46})(?![A-Za-z0-9_-])/gu,
            keywords: ["CFPAT-"],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("CONTENTFUL_PERSONAL_ACCESS_TOKEN", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
    ],
};
