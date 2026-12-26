import type { SecretLintRuleCreator } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export const messages = {
    JFROG_API_KEY: {
        en: (props: { TOKEN: string }) => `found JFrog API key: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `JFrogのAPIキー: ${props.TOKEN} がみつかりました`,
    },
    JFROG_REFERENCE_TOKEN: {
        en: (props: { TOKEN: string }) => `found JFrog reference token: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `JFrogのリファレンストークン: ${props.TOKEN} がみつかりました`,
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
        id: "@secretlint/secretlint-rule-jfrog",
        recommended: false,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/jfrog.md",
        },
    },
    patterns: [
        {
            // JFrog API keys: "AKCp" followed by 69 alphanumeric characters.
            // https://docs.jfrog.com/user-management/docs/identity-tokens
            pattern: /(?<![\p{Alphabetic}0-9_])AKCp[A-Za-z0-9]{69}(?![A-Za-z0-9_])/gu,
            keywords: [{ keyword: "AKCp", after: "[A-Za-z0-9]{69,}" }],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("JFROG_API_KEY", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
        {
            // JFrog reference tokens: "cmVmd" followed by 59 alphanumeric characters.
            // It is Base64 of "reftkn:".
            // https://docs.jfrog.com/user-management/docs/identity-tokens
            pattern: /(?<![\p{Alphabetic}0-9_+/-])cmVmd[A-Za-z0-9]{59}(?![A-Za-z0-9+/=_-])/gu,
            keywords: [{ keyword: "cmVmd", after: "[A-Za-z0-9]{59,}" }],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("JFROG_REFERENCE_TOKEN", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
    ],
};
