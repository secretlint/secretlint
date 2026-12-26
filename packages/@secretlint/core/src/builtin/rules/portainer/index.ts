import type { SecretLintRuleCreator } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export const messages = {
    PORTAINER_ACCESS_TOKEN: {
        en: (props: { TOKEN: string }) => `found Portainer access token: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `Portainerのアクセストークン: ${props.TOKEN} がみつかりました`,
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
        id: "@secretlint/secretlint-rule-portainer",
        recommended: false,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/portainer.md",
        },
    },
    patterns: [
        {
            // Portainer access tokens: "ptr_" followed by Base64 of 32 bytes.
            // https://github.com/portainer/portainer/blob/8c2f7164747030c85ad0e183810e32e4cea38861/api/apikey/service.go
            pattern: /(?<![\p{Alphabetic}0-9_])ptr_[A-Za-z0-9+/]{43}=(?![A-Za-z0-9+/=])/gu,
            keywords: [{ keyword: "ptr_", after: "[A-Za-z0-9+/]{43,}" }],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("PORTAINER_ACCESS_TOKEN", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
    ],
};
