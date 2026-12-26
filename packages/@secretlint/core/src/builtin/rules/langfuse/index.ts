import type { SecretLintRuleCreator } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export const messages = {
    LANGFUSE_SECRET_KEY: {
        en: (props: { TOKEN: string }) => `found Langfuse secret key: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `Langfuseのシークレットキー: ${props.TOKEN} がみつかりました`,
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
        id: "@secretlint/secretlint-rule-langfuse",
        recommended: false,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/langfuse.md",
        },
    },
    patterns: [
        {
            // Langfuse secret keys: "sk-lf-" + UUID.
            // A public key ("pk-lf-") is not a secret, so it is not reported.
            // https://langfuse.com/docs/api-and-data-platform/features/public-api
            pattern:
                /(?<![\p{Alphabetic}0-9_])sk-lf-[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}(?![A-Za-z0-9_-])/gu,
            keywords: ["sk-lf-"],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("LANGFUSE_SECRET_KEY", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
    ],
};
