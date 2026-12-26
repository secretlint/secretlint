import type { SecretLintRuleCreator } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export interface Options {
    allows?: string[];
    /**
     * Enable ID Scan Rule
     * Default: false
     */
    enableIDScanRule?: boolean;
}

/**
 * These should be ignored by default, because these are used in AWS example.
 * https://docs.aws.amazon.com/ja_jp/general/latest/gr/aws-access-keys-best-practices.html
 */
export const BUILTIN_IGNORED = {
    AWSAccountID: ["AKIAIOSFODNN7EXAMPLE"],
    AWSSecretAccessKey: ["wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY"],
};
export const messages = {
    AWSAccountID: {
        en: (props: { ID: string }) => `found AWS Account ID: ${props.ID}`,
        ja: (props: { ID: string }) => `AWS Account ID: ${props.ID} がみつかりました`,
    },
    AWSSecretAccessKey: {
        en: (props: { KEY: string }) => `found AWS Secret Access Key: ${props.KEY}`,
        ja: (props: { KEY: string }) => `AWS Secret Access Key: ${props.KEY} がみつかりました`,
    },
    AWSAccessKeyID: {
        en: (props: { ID: string }) => `found AWS Access Key ID: ${props.ID}`,
        ja: (props: { ID: string }) => `AWS Access Key Id: ${props.ID} がみつかりました`,
    },
    AWSBedrockAPIKey: {
        en: (props: { KEY: string }) => `found Amazon Bedrock API key: ${props.KEY}`,
        ja: (props: { KEY: string }) => `Amazon Bedrock APIキー: ${props.KEY} がみつかりました`,
    },
};
/*
  local aws="(AWS|aws|Aws)?_?" quote="(\"|')" connect="\s*(:|=>|=)\s*"
  local opt_quote="${quote}?"
  add_config 'secrets.providers' 'git secrets --aws-provider'

  add_config 'secrets.patterns' '(A3T[A-Z0-9]|AKIA|AGPA|AIDA|AROA|AIPA|ANPA|ANVA|ASIA)[A-Z0-9]{16}'

  add_config 'secrets.patterns' "${opt_quote}${aws}(SECRET|secret|Secret)?_?(ACCESS|access|Access)?_?(KEY|key|Key)${opt_quote}${connect}${opt_quote}[A-Za-z0-9/\+=]{40}${opt_quote}"

  add_config 'secrets.patterns' "${opt_quote}${aws}(ACCOUNT|account|Account)_?(ID|id|Id)?${opt_quote}${connect}${opt_quote}[0-9]{4}\-?[0-9]{4}\-?[0-9]{4}${opt_quote}"

  add_config 'secrets.allowed' 'AKIAIOSFODNN7EXAMPLE'
  add_config 'secrets.allowed' "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY"

  https://docs.cribl.io/docs/regexesyml
 */
// AWS Access Key ID
// Example) AKIAIOSFODNN7EXAMPLE
const AWSAccessKeyIDPattern = /\b(A3T[A-Z0-9]|AKIA|AGPA|AIDA|AROA|AIPA|ANPA|ANVA|ASIA)[A-Z0-9]{16}\b/g;
// git-secrets implementation match _KEY=XXX, but it is false-positive
// https://github.com/awslabs/git-secrets/blob/5e28df337746db4f070c84f7069d365bfd0d72a8/git-secrets#L239
// This Pattern match only `AWS?_SECRET_ACCESS_KEY=XXX`
const AWSSecretAccessKeyPattern = (() => {
    const AWS = "(?:AWS|aws|Aws)?_?";
    const QUOTE = `["']?`;
    const CONNECT = "\\s*(?::|=>|=)\\s*";
    return new RegExp(
        String.raw`${QUOTE}${AWS}(?:SECRET|secret|Secret)_?(?:ACCESS|access|Access)_?(?:KEY|key|Key)${QUOTE}${CONNECT}${QUOTE}(?<secret>[A-Za-z0-9/\+=]{40})${QUOTE}\b`,
        "g",
    );
})();
const AWSAccountIDPattern = (() => {
    const AWS = "(AWS|aws|Aws)?_?";
    const QUOTE = `("|')?`;
    const CONNECT = "\\s*(:|=>|=)\\s*";
    return new RegExp(
        String.raw`${QUOTE}${AWS}(ACCOUNT|account|Account)_?(ID|id|Id)?${QUOTE}${CONNECT}${QUOTE}[0-9]{4}\-?[0-9]{4}\-?[0-9]{4}${QUOTE}\b`,
        "g",
    );
})();

export const creator: SecretLintRuleCreator<Options> = {
    messages,
    meta: {
        id: "@secretlint/secretlint-rule-aws",
        recommended: true,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/aws.md",
        },
    },
    patterns: [
        {
            pattern: AWSAccessKeyIDPattern,
            // "asia" and "aida" appear often as words, so each prefix has a guard:
            // the upper case letters and digits that follow it in the ID
            keywords: [
                { keyword: "A3T", after: "[A-Z0-9]{17,}" },
                ...["AKIA", "AGPA", "AIDA", "AROA", "AIPA", "ANPA", "ANVA", "ASIA"].map((keyword) => {
                    return { keyword, after: "[A-Z0-9]{16,}" };
                }),
            ],
            scope: "line",
            // "AKIA..." is an ID, not a secret, so it is reported only if the option is set
            when: "options.enableIDScanRule",
            report(match, context) {
                // Built-in ignore
                if (BUILTIN_IGNORED.AWSAccountID.includes(match.text)) {
                    return;
                }
                const allowedResults = matchPatterns(match.text, context.options.allows ?? []);
                if (allowedResults.length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("AWSAccessKeyID", {
                        ID: match.text,
                    }),
                    range: match.range,
                });
            },
        },
        {
            // The connector between the name and the value may include line breaks, so the scope is "file"
            pattern: AWSAccountIDPattern,
            keywords: ["account"],
            scope: "file",
            // The keywords are common words, so the pattern should not run unless the option is set
            when: "options.enableIDScanRule",
            report(match, context) {
                const allowedResults = matchPatterns(match.text, context.options.allows ?? []);
                if (allowedResults.length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("AWSAccountID", {
                        ID: match.text,
                    }),
                    range: match.range,
                });
            },
        },
        {
            // The connector between the name and the value may include line breaks, so the scope is "file"
            pattern: AWSSecretAccessKeyPattern,
            // SECRET_?ACCESS of the pattern
            keywords: ["secret_access", "secretaccess"],
            scope: "file",
            report(match, context) {
                const key = match.captures[1] || "";
                // Built-in ignored
                if (BUILTIN_IGNORED.AWSSecretAccessKey.includes(key)) {
                    return;
                }
                const allowedResults = matchPatterns(key, context.options.allows ?? []);
                if (allowedResults.length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                // The match starts with the name of the variable. Report the range of the key
                const startIndex = match.range[0] + match.text.lastIndexOf(key);
                context.report({
                    message: t("AWSSecretAccessKey", {
                        KEY: key,
                    }),
                    range: [startIndex, startIndex + key.length],
                });
            },
        },
        {
            // Amazon Bedrock long-term API keys: "ABSK" + 109 or more characters of Base64.
            // https://github.com/awslabs/git-secrets/blob/7d6b970cbd3c216353cb22b383b70c150140662e/git-secrets
            // https://docs.aws.amazon.com/bedrock/latest/userguide/api-keys.html
            pattern: /(?<![\p{Alphabetic}0-9_+/-])ABSK[A-Za-z0-9+/]{109,269}={0,2}(?![A-Za-z0-9+/=])/gu,
            keywords: [{ keyword: "ABSK", after: "[A-Za-z0-9+/]{109,}" }],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("AWSBedrockAPIKey", { KEY: match.text }),
                    range: match.range,
                });
            },
        },
        {
            // Amazon Bedrock short-term API keys: "bedrock-api-key-" + Base64 of a presigned URL of "bedrock.amazonaws.com".
            // https://github.com/awslabs/git-secrets/blob/7d6b970cbd3c216353cb22b383b70c150140662e/git-secrets
            pattern:
                /(?<![\p{Alphabetic}0-9_-])bedrock-api-key-YmVkcm9jay5hbWF6b25hd3MuY29t[A-Za-z0-9+/]{100,5000}={0,2}(?![A-Za-z0-9+/=])/gu,
            keywords: ["bedrock-api-key-YmVkcm9jay5hbWF6b25hd3MuY29t"],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("AWSBedrockAPIKey", { KEY: match.text }),
                    range: match.range,
                });
            },
        },
    ],
};
