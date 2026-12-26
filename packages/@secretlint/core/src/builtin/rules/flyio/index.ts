import type { SecretLintRuleCreator } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export const messages = {
    FLYIO_ACCESS_TOKEN: {
        en: (props: { TOKEN: string }) => `found Fly.io access token: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `Fly.ioのアクセストークン: ${props.TOKEN} がみつかりました`,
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
        id: "@secretlint/secretlint-rule-flyio",
        recommended: false,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/flyio.md",
        },
    },
    patterns: [
        {
            // Fly.io access tokens: "fm2_" + base64. "FlyV1 " can be before it.
            // More tokens can follow, separated by ",". Each token is one match, so `allows` for one token does not hide the others.
            // https://fly.io/docs/security/tokens/
            // https://github.com/superfly/macaroon/blob/74397aecd6afafce8136063d0feb546157477f1b/macaroon.go
            pattern: /(?<![\p{Alphabetic}0-9_])(?:FlyV1 )?fm2_[A-Za-z0-9+\/]{100,2000}={0,2}(?![A-Za-z0-9+\/])/gu,
            keywords: [{ keyword: "fm2_", after: "[A-Za-z0-9+/]{100,}" }],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("FLYIO_ACCESS_TOKEN", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
    ],
};
