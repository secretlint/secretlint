import type { SecretLintRuleCreator } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export const messages = {
    AZURE_KEY: {
        en: (props: { TOKEN: string }) => `found Azure key: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `Azureのキー: ${props.TOKEN} がみつかりました`,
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
    ],
};
