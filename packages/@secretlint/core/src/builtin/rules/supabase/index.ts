import type { SecretLintRuleCreator } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export const messages = {
    SUPABASE_PERSONAL_ACCESS_TOKEN: {
        en: (props: { TOKEN: string }) => `found Supabase personal access token: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `Supabaseパーソナルアクセストークン: ${props.TOKEN} がみつかりました`,
    },
    SUPABASE_SECRET_KEY: {
        en: (props: { TOKEN: string }) => `found Supabase secret key: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `Supabaseシークレットキー: ${props.TOKEN} がみつかりました`,
    },
};

export type Options = {
    /**
     * Define allow pattern written by RegExp-like strings
     * See https://github.com/textlint/regexp-string-matcher#regexp-like-string
     **/
    allows?: string[];
};

/**
 * The secret key of the local development stack of Supabase CLI.
 * It is the same for everyone and works only with the local stack, so it is not a secret.
 * https://github.com/supabase/cli/blob/1ccf06ce3de1a801915936c6042da1815859b4ee/packages/stack/src/Defaults.ts
 * The prefix is apart, so that secret scanners do not report this file.
 */
const LOCAL_SECRET_KEY = `sb_secret_${"N7UND0UgjKTVK-Uodkm0Hg_xSvEMPvz"}`;

export const creator: SecretLintRuleCreator<Options> = {
    messages,
    meta: {
        id: "@secretlint/secretlint-rule-supabase",
        recommended: true,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/supabase.md",
        },
    },
    patterns: [
        {
            // Supabase access tokens: "sbp_", "sbp_oauth_", or "sbp_v0_" + 40 lowercase hex characters.
            // The format is the same as the validator of Supabase CLI:
            // https://github.com/supabase/cli/blob/b42c8917509717ebfa434c47cdb520ad511d306b/apps/cli/src/auth/access-token.ts
            pattern: /(?<!\p{ID_Continue})sbp_(?:oauth_|v0_)?[a-f0-9]{40}(?!\p{ID_Continue})/gu,
            keywords: ["sbp_"],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("SUPABASE_PERSONAL_ACCESS_TOKEN", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
        {
            // Supabase secret keys: "sb_secret_" + 31 base64url characters.
            // A publishable key ("sb_publishable_") is safe to share, so it is not reported.
            // https://supabase.com/docs/guides/getting-started/api-keys
            pattern: /(?<!\p{ID_Continue})sb_secret_[A-Za-z0-9_-]{31}(?![A-Za-z0-9_-])/gu,
            keywords: ["sb_secret_"],
            scope: "line",
            report(match, context) {
                if (match.text === LOCAL_SECRET_KEY) {
                    return;
                }
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("SUPABASE_SECRET_KEY", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
    ],
};
