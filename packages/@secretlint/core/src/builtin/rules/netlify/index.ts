import type { SecretLintRuleCreator } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export const messages = {
    NETLIFY_ACCESS_TOKEN: {
        en: (props: { TOKEN: string }) => `found Netlify access token: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `Netlifyのアクセストークン: ${props.TOKEN} がみつかりました`,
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
        id: "@secretlint/secretlint-rule-netlify",
        recommended: false,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/netlify.md",
        },
    },
    patterns: [
        {
            // Netlify tokens: "nfp_" (personal access token), "nfc_" (CLI), "nfo_" (OAuth), "nfu_" (user interface), or "nfb_" (build) + 36 characters.
            // The tests of the official CLI have "nfp_", and the published tokens have 40 characters in total.
            // https://docs.netlify.com/api-and-cli-guides/api-guides/get-started-with-api/
            // https://github.com/netlify/cli/blob/34fe1e88e763ebfd2e7b879b029e3af53014db45/tests/unit/commands/login/login.test.ts
            pattern: /(?<![\p{Alphabetic}0-9_])nf[pcoub]_[A-Za-z0-9]{36}(?![\p{Alphabetic}0-9_])/gu,
            keywords: ["nfp_", "nfc_", "nfo_", "nfu_", "nfb_"].map((keyword) => ({
                keyword,
                after: "[A-Za-z0-9]{36,}",
            })),
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("NETLIFY_ACCESS_TOKEN", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
    ],
};
