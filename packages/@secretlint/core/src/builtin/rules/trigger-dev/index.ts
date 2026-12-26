import type { SecretLintRuleCreator } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export const messages = {
    TRIGGER_DEV_SECRET_KEY: {
        en: (props: { TOKEN: string }) => `found Trigger.dev secret key: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `Trigger.devのシークレットキー: ${props.TOKEN} がみつかりました`,
    },
    TRIGGER_DEV_ACCESS_TOKEN: {
        en: (props: { TOKEN: string }) => `found Trigger.dev access token: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `Trigger.devのアクセストークン: ${props.TOKEN} がみつかりました`,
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
        id: "@secretlint/secretlint-rule-trigger-dev",
        recommended: false,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/trigger-dev.md",
        },
    },
    patterns: [
        {
            // Trigger.dev secret keys: "tr_dev_", "tr_stg_", "tr_prod_", or "tr_preview_" followed by 20, 24, or 30 alphanumeric characters.
            // "sk_" can follow the prefix.
            // https://github.com/triggerdotdev/trigger.dev/blob/33ff850594f22d5bb0303c45cc9a5be500c6e039/packages/core/src/v3/apiKeys.ts
            pattern:
                /(?<![\p{Alphabetic}0-9_])tr_(?:dev|stg|prod|preview)_(?:sk_)?(?:[A-Za-z0-9]{30}|[A-Za-z0-9]{24}|[A-Za-z0-9]{20})(?![A-Za-z0-9_])/gu,
            keywords: ["tr_dev_", "tr_stg_", "tr_prod_", "tr_preview_"],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("TRIGGER_DEV_SECRET_KEY", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
        {
            // Trigger.dev access tokens: "tr_pat_" (personal) or "tr_oat_" (organization) followed by 40 or 42 alphanumeric characters.
            // https://github.com/triggerdotdev/trigger.dev/blob/33ff850594f22d5bb0303c45cc9a5be500c6e039/packages/core/src/v3/apiKeys.ts
            pattern: /(?<![\p{Alphabetic}0-9_])tr_(?:pat|oat)_(?:[A-Za-z0-9]{42}|[a-z0-9]{40})(?![A-Za-z0-9_])/gu,
            keywords: ["tr_pat_", "tr_oat_"],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("TRIGGER_DEV_ACCESS_TOKEN", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
    ],
};
