import type { SecretLintRuleCreator } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export const messages = {
    PINECONE_API_KEY: {
        en: (props: { TOKEN: string }) => `found Pinecone API key: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `PineconeのAPIキー: ${props.TOKEN} がみつかりました`,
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
        id: "@secretlint/secretlint-rule-pinecone",
        recommended: false,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/pinecone.md",
        },
    },
    patterns: [
        {
            // Pinecone API keys: "pcsk_" followed by a key ID, "_", and 62 or 63 alphanumeric characters.
            // The official source has only the prefix. The lengths are the same as real files in public repositories.
            // https://docs.pinecone.io/llms-full.txt
            pattern: /(?<![\p{Alphabetic}0-9_])pcsk_[A-Za-z0-9]{5,6}_[A-Za-z0-9]{62,63}(?![A-Za-z0-9_])/gu,
            keywords: ["pcsk_"],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("PINECONE_API_KEY", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
    ],
};
