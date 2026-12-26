import type { SecretLintRuleCreator } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export const messages = {
    AZURE_KEY: {
        en: (props: { TOKEN: string }) => `found Azure key: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `Azureのキー: ${props.TOKEN} がみつかりました`,
    },
    AZURE_ENTRA_CLIENT_SECRET: {
        en: (props: { TOKEN: string }) => `found client secret of Microsoft Entra ID: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) =>
            `Microsoft Entra IDのクライアントシークレット: ${props.TOKEN} がみつかりました`,
    },
    AZURE_STORAGE_ACCOUNT_KEY: {
        en: (props: { TOKEN: string }) => `found Azure Storage account key: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `Azure Storageのアカウントキー: ${props.TOKEN} がみつかりました`,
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
        id: "@secretlint/secretlint-rule-azure-key",
        recommended: false,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/azure-key.md",
        },
    },
    patterns: [
        {
            // Keys with the signature "JQQJ9": Azure OpenAI, Azure AI services, Azure DevOps personal access tokens, and so on.
            // 52 random characters + "JQQJ9" and a version + the time, the service, and the checksum
            // The format is the same as the pattern of Microsoft (UnclassifiedLegacyCommonAnnotatedSecurityKey).
            // https://github.com/microsoft/security-utilities/blob/0a3df267d62030a6eb89acc913a9a0a4c8b709bc/GeneratedRegexPatterns/HighConfidenceSecurityModels.json
            // https://learn.microsoft.com/en-us/azure/devops/organizations/accounts/use-personal-access-tokens-to-authenticate
            pattern:
                /(?<![A-Za-z0-9])[A-Za-z0-9]{52}JQQJ9[9DH][A-Za-z0-9][A-L][A-Za-z0-9]{16}[A-Za-z][A-Za-z0-9]{7}(?:[A-Za-z0-9]{2}==)?(?![A-Za-z0-9])/g,
            keywords: ["JQQJ99", "JQQJ9D", "JQQJ9H"],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("AZURE_KEY", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
        {
            // Client secrets of Microsoft Entra ID (Azure AD) applications: 3 characters + "7Q~" or "8Q~" + 31 to 34 characters.
            // The format is the same as the pattern of Microsoft (AadClientAppIdentifiableCredentials).
            // https://github.com/microsoft/security-utilities/blob/0a3df267d62030a6eb89acc913a9a0a4c8b709bc/GeneratedRegexPatterns/PreciselyClassifiedSecurityKeys.json
            pattern:
                /(?<![\p{Alphabetic}0-9_~.+/-])[A-Za-z0-9_~.-]{3}[78]Q~[A-Za-z0-9_~.-]{31,34}(?![A-Za-z0-9_~.+/-])/gu,
            keywords: [
                { keyword: "7Q~", after: "[A-Za-z0-9_~.-]{31,}" },
                { keyword: "8Q~", after: "[A-Za-z0-9_~.-]{31,}" },
            ],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("AZURE_ENTRA_CLIENT_SECRET", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
        {
            // Account keys of Azure Storage: Base64 that has the signature "+ASt".
            // The format is the same as the pattern of Microsoft (AzureStorageAccountIdentifiableKey).
            // https://github.com/microsoft/security-utilities/blob/0a3df267d62030a6eb89acc913a9a0a4c8b709bc/GeneratedRegexPatterns/PreciselyClassifiedSecurityKeys.json
            pattern: /(?<![A-Za-z0-9+/_-])[A-Za-z0-9+/]{76}\+ASt[A-Za-z0-9+/]{5}[AQgw]==(?![A-Za-z0-9+/_=-])/gu,
            keywords: [{ keyword: "+ASt", after: "[A-Za-z0-9+/]{6,}" }],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("AZURE_STORAGE_ACCOUNT_KEY", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
    ],
};
