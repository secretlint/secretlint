import type { SecretLintRuleCreator } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export const messages = {
    DROPBOX_ACCESS_TOKEN: {
        en: (props: { TOKEN: string }) => `found Dropbox access token: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `Dropboxのアクセストークン: ${props.TOKEN} がみつかりました`,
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
        id: "@secretlint/secretlint-rule-dropbox",
        recommended: false,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/dropbox.md",
        },
    },
    patterns: [
        {
            // Dropbox access tokens: "sl." or "sl.u." followed by 130 or more characters of "[A-Za-z0-9_-]".
            // The official source has only the prefix. The length is the same as real files in public repositories, and as the pattern of TruffleHog.
            // https://github.com/dropbox/dbxcli/blob/fea1bf5cf271832cb474ac652ebc21847ce6a9c1/docs/automation.md
            pattern: /(?<![\p{Alphabetic}0-9_.-])sl\.(?:u\.)?[A-Za-z0-9_-]{130,2000}(?![A-Za-z0-9_-])/gu,
            keywords: [
                { keyword: "sl.", after: "[A-Za-z0-9_-]{130,}" },
                { keyword: "sl.u.", after: "[A-Za-z0-9_-]{130,}" },
            ],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("DROPBOX_ACCESS_TOKEN", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
    ],
};
