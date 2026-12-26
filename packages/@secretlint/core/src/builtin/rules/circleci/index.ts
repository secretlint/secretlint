import type { SecretLintRuleCreator } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export const messages = {
    CIRCLECI_PERSONAL_API_TOKEN: {
        en: (props: { TOKEN: string }) => `found CircleCI personal API token: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `CircleCIの個人用APIトークン: ${props.TOKEN} がみつかりました`,
    },
    CIRCLECI_PROJECT_API_TOKEN: {
        en: (props: { TOKEN: string }) => `found CircleCI project API token: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `CircleCIのプロジェクト用APIトークン: ${props.TOKEN} がみつかりました`,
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
        id: "@secretlint/secretlint-rule-circleci",
        recommended: false,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/circleci.md",
        },
    },
    patterns: [
        {
            // CircleCI personal API tokens: "CCIPAT_" followed by a Base58 ID, "_", and 40 lowercase hexadecimal characters.
            // https://circleci.com/changelog/new-format-for-api-access-tokens/
            pattern: /(?<![\p{Alphabetic}0-9_])CCIPAT_[1-9A-HJ-NP-Za-km-z]{21,22}_[a-f0-9]{40}(?![A-Za-z0-9_])/gu,
            keywords: ["CCIPAT_"],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("CIRCLECI_PERSONAL_API_TOKEN", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
        {
            // CircleCI project API tokens: "CCIPRJ_" followed by a Base58 ID, "_", and 40 lowercase hexadecimal characters.
            // A token in the URL of a status badge is not reported, because the badge of a private project needs it in public.
            // https://circleci.com/changelog/new-format-for-api-access-tokens/
            // https://circleci.com/docs/guides/integration/status-badges/
            pattern:
                /(?<![\p{Alphabetic}0-9_])(?<!(?:\.svg|badge|shield|insights-snapshot)[^\s"'<>()]{0,300})CCIPRJ_[1-9A-HJ-NP-Za-km-z]{21,22}_[a-f0-9]{40}(?![A-Za-z0-9_])/gu,
            keywords: ["CCIPRJ_"],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("CIRCLECI_PROJECT_API_TOKEN", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
    ],
};
