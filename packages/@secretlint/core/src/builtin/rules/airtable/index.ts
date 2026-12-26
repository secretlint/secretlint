import type { SecretLintRuleCreator } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export const messages = {
    AIRTABLE_PERSONAL_ACCESS_TOKEN: {
        en: (props: { TOKEN: string }) => `found Airtable personal access token: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `Airtableの個人用アクセストークン: ${props.TOKEN} がみつかりました`,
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
        id: "@secretlint/secretlint-rule-airtable",
        recommended: false,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/airtable.md",
        },
    },
    patterns: [
        {
            // Airtable personal access tokens: "pat" and 14 alphanumeric characters, ".", and 64 lowercase hexadecimal characters.
            // "pat" is a part of many words, so the keyword has a guard.
            // The official source has only the prefix. The length is the same as real files in public repositories, and as the pattern of Betterleaks.
            // https://airtable.com/developers/web/guides/personal-access-tokens.md
            pattern: /(?<![\p{Alphabetic}0-9_])pat[A-Za-z0-9]{14}\.[a-f0-9]{64}(?![A-Za-z0-9_])/gu,
            keywords: [{ keyword: "pat", after: "[A-Za-z0-9]{14,}" }],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("AIRTABLE_PERSONAL_ACCESS_TOKEN", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
    ],
};
