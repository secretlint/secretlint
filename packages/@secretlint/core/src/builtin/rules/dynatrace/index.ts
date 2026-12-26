import type { SecretLintRuleCreator } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export const messages = {
    DYNATRACE_TOKEN: {
        en: (props: { TOKEN: string }) => `found Dynatrace token: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `Dynatraceのトークン: ${props.TOKEN} がみつかりました`,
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
        id: "@secretlint/secretlint-rule-dynatrace",
        recommended: false,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/dynatrace.md",
        },
    },
    patterns: [
        {
            // Dynatrace tokens: a prefix such as "dt0c01" or "dt0s02" + "." + 24 characters (public) + "." + 64 characters (secret).
            // https://docs.dynatrace.com/docs/manage/identity-access-management/access-tokens-and-oauth-clients/access-tokens
            pattern: /(?<![\p{Alphabetic}0-9_])dt0[cs]\d{2}\.[A-Z0-9]{24}\.[A-Z0-9]{64}(?![\p{Alphabetic}0-9_])/gu,
            keywords: ["dt0c", "dt0s"],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("DYNATRACE_TOKEN", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
    ],
};
