import type { SecretLintRuleCreator } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export const messages = {
    BUILDKITE_API_ACCESS_TOKEN: {
        en: (props: { TOKEN: string }) => `found Buildkite API access token: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `BuildkiteのAPIアクセストークン: ${props.TOKEN} がみつかりました`,
    },
    BUILDKITE_TOKEN: {
        en: (props: { TOKEN: string }) => `found Buildkite token: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `Buildkiteのトークン: ${props.TOKEN} がみつかりました`,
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
        id: "@secretlint/secretlint-rule-buildkite",
        recommended: false,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/buildkite.md",
        },
    },
    patterns: [
        {
            // Buildkite API access tokens: "bkua_" + 40 hex characters, or the longer form (53 characters in the docs).
            // The official redactor says that a token body has 38 or more characters of base64url and ".".
            // A "." at the end is left out, because it is the end of a sentence.
            // https://buildkite.com/docs/platform/security/tokens
            // https://github.com/buildkite/agent/blob/11987879900ddc8e83d86862b951d3219b0f0275/internal/redact/redact.go
            // https://docs.github.com/en/code-security/secret-scanning/introduction/supported-secret-scanning-patterns
            pattern: /(?<![\p{Alphabetic}0-9_])bkua_[A-Za-z0-9_.-]{37,127}[A-Za-z0-9_-](?![A-Za-z0-9_-])/gu,
            keywords: ["bkua_"],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("BUILDKITE_API_ACCESS_TOKEN", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
        {
            // Other Buildkite tokens, such as the ones of agents, clusters, and packages.
            // The prefixes are the ones of the official redactor. The longest token in the docs has 333 characters after the prefix, and job acquisition tokens are JWTs.
            // https://github.com/buildkite/agent/blob/11987879900ddc8e83d86862b951d3219b0f0275/internal/redact/redact.go
            pattern:
                /(?<![\p{Alphabetic}0-9_])bk(?:aa|jat|aj|ar|awi|ur|tx|cqt|ct|pt|rt|tr|at|pat|ps|wi)_[A-Za-z0-9_.-]{37,2047}[A-Za-z0-9_-](?![A-Za-z0-9_-])/gu,
            keywords: [
                "bkaa_",
                "bkjat_",
                "bkaj_",
                "bkar_",
                "bkawi_",
                "bkur_",
                "bktx_",
                "bkcqt_",
                "bkct_",
                "bkpt_",
                "bkrt_",
                "bktr_",
                "bkat_",
                "bkpat_",
                "bkps_",
                "bkwi_",
            ],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("BUILDKITE_TOKEN", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
    ],
};
