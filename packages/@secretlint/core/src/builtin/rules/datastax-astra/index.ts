import type { SecretLintRuleCreator } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export const messages = {
    DATASTAX_ASTRA_DB_APPLICATION_TOKEN: {
        en: (props: { TOKEN: string }) => `found DataStax Astra DB application token: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) =>
            `DataStax Astra DBのアプリケーショントークン: ${props.TOKEN} がみつかりました`,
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
        id: "@secretlint/secretlint-rule-datastax-astra",
        recommended: false,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/datastax-astra.md",
        },
    },
    patterns: [
        {
            // DataStax Astra DB application tokens: "AstraCS:" followed by 20 to 128 characters of "[A-Za-z0-9:]".
            // The official source has only the prefix. The pattern of Betterleaks has 20 or more characters without ":".
            // https://docs.datastax.com/en/astra-db-serverless/administration/manage-application-tokens.html
            pattern: /(?<![\p{Alphabetic}0-9_])AstraCS:[A-Za-z0-9:]{20,128}(?![A-Za-z0-9:_-])/gu,
            keywords: ["AstraCS:"],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("DATASTAX_ASTRA_DB_APPLICATION_TOKEN", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
    ],
};
