import type { SecretLintRuleCreator } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export const messages = {
    KONG_KONNECT_ACCESS_TOKEN: {
        en: (props: { TOKEN: string }) => `found Kong Konnect access token: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `Kong Konnectのアクセストークン: ${props.TOKEN} がみつかりました`,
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
        id: "@secretlint/secretlint-rule-kong-konnect",
        recommended: false,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/kong-konnect.md",
        },
    },
    patterns: [
        {
            // Kong Konnect access tokens: "kpat_" (personal) or "spat_" (system account) followed by 49 alphanumeric characters.
            // The official source has only the prefix. The length is the same as real files in public repositories, and as the pattern of TruffleHog.
            // https://github.com/Kong/kong-operator/blob/4b57962fdd3014ae3e5afc3e8a1359cb5bd62389/api/konnect/v1alpha1/konnect_apiauthconfiguration_types.go
            pattern: /(?<![\p{Alphabetic}0-9_])[ks]pat_[A-Za-z0-9]{49}(?![A-Za-z0-9_])/gu,
            keywords: [
                { keyword: "kpat_", after: "[A-Za-z0-9]{49,}" },
                { keyword: "spat_", after: "[A-Za-z0-9]{49,}" },
            ],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("KONG_KONNECT_ACCESS_TOKEN", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
    ],
};
