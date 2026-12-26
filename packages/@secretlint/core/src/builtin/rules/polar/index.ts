import type { SecretLintRuleCreator } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export const messages = {
    POLAR_ACCESS_TOKEN: {
        en: (props: { TOKEN: string }) => `found Polar access token: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `Polarのアクセストークン: ${props.TOKEN} がみつかりました`,
    },
    POLAR_WEBHOOK_SECRET: {
        en: (props: { TOKEN: string }) => `found Polar webhook secret: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `Polarのwebhookシークレット: ${props.TOKEN} がみつかりました`,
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
        id: "@secretlint/secretlint-rule-polar",
        recommended: false,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/polar.md",
        },
    },
    patterns: [
        {
            // Polar organization access tokens ("polar_oat_") and personal access tokens ("polar_pat_"): 37 random characters + 6 characters of the checksum.
            // https://docs.polar.sh/integrate/oat
            // https://github.com/polarsource/polar/blob/c41d6cddcde94ef762f6f1d229c72467d2c4ac79/server/polar/kit/crypto.py
            pattern: /(?<![\p{Alphabetic}0-9_])polar_[op]at_[A-Za-z0-9]{43}(?![\p{Alphabetic}0-9_])/gu,
            keywords: ["polar_oat_", "polar_pat_"],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("POLAR_ACCESS_TOKEN", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
        {
            // Polar webhook secrets: "polar_whs_" + 37 random characters + 6 characters of the checksum.
            // Polar issues new secrets as "whsec_" since 2026-06-29, but the issued ones still work. "whsec_" is not a prefix of Polar only.
            // https://github.com/polarsource/polar/blob/35fdc341cb5e09c636bd9c0fb333086f5a7ed557/server/polar/oauth2/constants.py
            // https://github.com/polarsource/polar/blob/35fdc341cb5e09c636bd9c0fb333086f5a7ed557/server/polar/webhook/service.py
            pattern: /(?<![\p{Alphabetic}0-9_])polar_whs_[A-Za-z0-9]{43}(?![\p{Alphabetic}0-9_])/gu,
            keywords: ["polar_whs_"],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("POLAR_WEBHOOK_SECRET", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
    ],
};
