import type { SecretLintRuleCreator } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export const messages = {
    DATABRICKS_PERSONAL_ACCESS_TOKEN: {
        en: (props: { ID: string }) => `found Databricks personal access token: ${props.ID}`,
        ja: (props: { ID: string }) => `Databricks personal access token: ${props.ID} がみつかりました`,
    },
    DATABRICKS_OAUTH_SECRET: {
        en: (props: { SECRET: string }) => `found Databricks OAuth secret: ${props.SECRET}`,
        ja: (props: { SECRET: string }) => `Databricks OAuthシークレット: ${props.SECRET} がみつかりました`,
    },
};

export type Options = {
    allows?: string[];
};

export const creator: SecretLintRuleCreator<Options> = {
    messages,
    meta: {
        id: "@secretlint/secretlint-rule-databricks",
        recommended: true,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/databricks.md",
        },
    },
    patterns: [
        {
            // Databricks personal access tokens:
            // - Prefix: `dapi`
            // - Body: 32 hexadecimal characters (Databricks issues lowercase,
            //   but match case-insensitively to be lenient)
            // - Optional suffix: `-<single digit>`
            // Reference:
            // - https://docs.databricks.com/aws/en/dev-tools/auth/pat
            // - https://docs.github.com/en/code-security/secret-scanning/secret-scanning-patterns
            pattern: /(?<!\p{L})dapi[A-Fa-f0-9]{32}(?:-[0-9])?(?![A-Fa-f0-9])/gu,
            keywords: ["dapi"],
            scope: "line",
            report(match, context) {
                const allowedResults = matchPatterns(match.text, context.options.allows ?? []);
                if (allowedResults.length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("DATABRICKS_PERSONAL_ACCESS_TOKEN", {
                        ID: match.text,
                    }),
                    range: match.range,
                });
            },
        },
        {
            // Databricks OAuth secrets of a service principal: "dose" + 32 lowercase hexadecimal characters.
            // "dose" is an English word, so the keyword has a guard.
            // https://docs.databricks.com/aws/en/dev-tools/auth/oauth-m2m
            // https://github.com/databricks/dbt-databricks/blob/1b74fc2e1120a35d24530b01e3574d4f351a7be4/dbt/adapters/databricks/credentials.py
            pattern: /(?<![\p{Alphabetic}0-9_])dose[a-f0-9]{32}(?![\p{Alphabetic}0-9_])/gu,
            keywords: [{ keyword: "dose", after: "[a-f0-9]{32,}" }],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("DATABRICKS_OAUTH_SECRET", { SECRET: match.text }),
                    range: match.range,
                });
            },
        },
    ],
};
