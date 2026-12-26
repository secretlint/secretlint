import type { SecretLintRuleCreator } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export const messages = {
    SQUARE_APPLICATION_SECRET: {
        en: (props: { TOKEN: string }) => `found Square application secret: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `Squareのアプリケーションシークレット: ${props.TOKEN} がみつかりました`,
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
        id: "@secretlint/secretlint-rule-square",
        recommended: false,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/square.md",
        },
    },
    patterns: [
        {
            // Square application secrets: "sq0csp-" (production) or "sandbox-sq0csb-" (sandbox) followed by 43 characters of "[A-Za-z0-9_-]".
            // The access tokens ("EAAA") are not detected, because other services use the same prefix.
            // https://developer.squareup.com/reference/square/o-auth/obtain-token
            pattern: /(?<![\p{Alphabetic}0-9_])(?:sandbox-sq0csb|sq0csp)-[A-Za-z0-9_-]{43}(?![A-Za-z0-9_-])/gu,
            keywords: ["sq0csp-", "sandbox-sq0csb-"],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("SQUARE_APPLICATION_SECRET", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
    ],
};
