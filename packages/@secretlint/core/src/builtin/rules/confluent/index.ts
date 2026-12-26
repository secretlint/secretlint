import type { SecretLintRuleCreator } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export const messages = {
    CONFLUENT_API_SECRET: {
        en: (props: { TOKEN: string }) => `found Confluent Cloud API secret: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `Confluent CloudのAPIシークレット: ${props.TOKEN} がみつかりました`,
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
        id: "@secretlint/secretlint-rule-confluent",
        recommended: false,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/confluent.md",
        },
    },
    patterns: [
        {
            // Confluent Cloud API secrets: "cflt" followed by 60 characters of Base64.
            // The last 6 characters are a checksum.
            // The secrets created before July 30, 2025 do not have the prefix, so the rule does not detect them.
            // https://docs.confluent.io/cloud/current/security/authenticate/workload-identities/service-accounts/api-keys/overview.md
            pattern: /(?<![\p{Alphabetic}0-9_+/-])cflt[A-Za-z0-9+/]{60}(?![A-Za-z0-9+/=_-])/gu,
            keywords: [{ keyword: "cflt", after: "[A-Za-z0-9+/]{60,}" }],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("CONFLUENT_API_SECRET", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
    ],
};
