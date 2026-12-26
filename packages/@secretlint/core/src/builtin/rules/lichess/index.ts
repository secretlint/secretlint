import type { SecretLintRuleCreator } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export const messages = {
    LICHESS_ACCESS_TOKEN: {
        en: (props: { TOKEN: string }) => `found Lichess access token: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `Lichessのアクセストークン: ${props.TOKEN} がみつかりました`,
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
        id: "@secretlint/secretlint-rule-lichess",
        recommended: false,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/lichess.md",
        },
    },
    patterns: [
        {
            // Lichess access tokens: "lip_" (personal) or "lio_" (OAuth) followed by 16 to 60 alphanumeric characters.
            // The official source has only the prefix. The length is the same as real files in public repositories, and as the pattern of Betterleaks.
            // https://github.com/lichess-org/external-engine/blob/d0eeb24229bae3cf5eb1e6696c0487ea05ef09ad/README.md
            pattern: /(?<![\p{Alphabetic}0-9_])li[po]_[A-Za-z0-9]{16,60}(?![A-Za-z0-9_])/gu,
            keywords: [
                { keyword: "lip_", after: "[A-Za-z0-9]{16,}" },
                { keyword: "lio_", after: "[A-Za-z0-9]{16,}" },
            ],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("LICHESS_ACCESS_TOKEN", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
    ],
};
