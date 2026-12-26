import type { SecretLintRuleCreator } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export const messages = {
    ASAAS_API_KEY: {
        en: (props: { TOKEN: string }) => `found Asaas API key: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `AsaasのAPIキー: ${props.TOKEN} がみつかりました`,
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
        id: "@secretlint/secretlint-rule-asaas",
        recommended: false,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/asaas.md",
        },
    },
    patterns: [
        {
            // Asaas API keys: "$aact_prod_" (production) or "$aact_hmlg_" (sandbox) followed by 20 or more characters of "[A-Za-z0-9+/=:-]".
            // The official source has only the prefixes. The keys in public repositories have 166 characters.
            // https://docs.asaas.com/changelog/novidade-novo-prefixo-de-identifica%C3%A7%C3%A3o-das-chaves-api
            pattern: /\$aact_(?:prod|hmlg)_[A-Za-z0-9+/=:-]{20,300}(?![A-Za-z0-9+/=:_-])/gu,
            keywords: ["$aact_prod_", "$aact_hmlg_"],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("ASAAS_API_KEY", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
    ],
};
