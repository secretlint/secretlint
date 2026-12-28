import type { SecretLintRuleCreator } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export const messages = {
    GODADDY_PERSONAL_ACCESS_TOKEN: {
        en: (props: { TOKEN: string }) => `found GoDaddy personal access token: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `GoDaddyの個人用アクセストークン: ${props.TOKEN} がみつかりました`,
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
        id: "@secretlint/secretlint-rule-godaddy",
        recommended: false,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/godaddy.md",
        },
    },
    patterns: [
        {
            // GoDaddy personal access tokens: "gd_pat_" followed by 43 characters of Base64 URL, "_", and 8 hexadecimal characters.
            // The official source has only the prefix. The rest is the same as a real file in a public repository,
            // where the last 8 characters are the CRC32 of the characters before the last "_".
            // https://github.com/godaddy/cli/blob/1ebf6966dbdaed13e989c13d195a843d8c2df688/rust/src/pat/mod.rs
            pattern: /(?<![\p{Alphabetic}0-9_])gd_pat_[A-Za-z0-9_-]{43}_[0-9a-f]{8}(?![A-Za-z0-9_-])/gu,
            keywords: ["gd_pat_"],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("GODADDY_PERSONAL_ACCESS_TOKEN", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
    ],
};
