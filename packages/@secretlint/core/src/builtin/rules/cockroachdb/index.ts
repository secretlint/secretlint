import type { SecretLintRuleCreator } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export const messages = {
    COCKROACHDB_CLOUD_API_KEY: {
        en: (props: { TOKEN: string }) => `found CockroachDB Cloud API key: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `CockroachDB CloudのAPIキー: ${props.TOKEN} がみつかりました`,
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
        id: "@secretlint/secretlint-rule-cockroachdb",
        recommended: false,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/cockroachdb.md",
        },
    },
    patterns: [
        {
            // CockroachDB Cloud API keys: "CCDB1_" followed by an ID of 22 characters, "_", and 40 alphanumeric characters.
            // https://github.com/cockroachdb/terraform-provider-cockroach/blob/56ba4118b73bc1d771ecc2be8de9eaa34ecc6fc0/internal/provider/api_key_resource.go
            pattern: /(?<![\p{Alphabetic}0-9_])CCDB1_[A-Za-z0-9]{22}_[A-Za-z0-9]{40}(?![A-Za-z0-9_])/gu,
            keywords: ["CCDB1_"],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("COCKROACHDB_CLOUD_API_KEY", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
    ],
};
