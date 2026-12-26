import type { SecretLintRuleCreator } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export const messages = {
    CLOUDFLARE_GLOBAL_API_KEY: {
        en: (props: { TOKEN: string }) => `found Cloudflare Global API Key: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `Cloudflare Global API Keyが見つかりました: ${props.TOKEN}`,
    },
    CLOUDFLARE_USER_API_TOKEN: {
        en: (props: { TOKEN: string }) => `found Cloudflare User API Token: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `Cloudflare User API Tokenが見つかりました: ${props.TOKEN}`,
    },
    CLOUDFLARE_ACCOUNT_API_TOKEN: {
        en: (props: { TOKEN: string }) => `found Cloudflare Account API Token: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `Cloudflare Account API Tokenが見つかりました: ${props.TOKEN}`,
    },
    CLOUDFLARE_ORIGIN_CA_KEY: {
        en: (props: { TOKEN: string }) => `found Cloudflare Origin CA Key: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `Cloudflare Origin CA Keyが見つかりました: ${props.TOKEN}`,
    },
};

export type Options = {
    /**
     * Define allow pattern written by RegExp-like strings
     * See https://github.com/textlint/regexp-string-matcher#regexp-like-string
     **/
    allows?: string[];
};

type CLOUDFLARE_TOKEN_TYPE = "cfk" | "cfut" | "cfat";
const messageIdMap: Record<CLOUDFLARE_TOKEN_TYPE, keyof typeof messages> = {
    cfk: "CLOUDFLARE_GLOBAL_API_KEY",
    cfut: "CLOUDFLARE_USER_API_TOKEN",
    cfat: "CLOUDFLARE_ACCOUNT_API_TOKEN",
};

// Cloudflare prefixed token format: {prefix}_{40 chars body}{8 chars checksum}
// The checksum is CRC32 of the body encoded as 8 lowercase hex chars (fixed length).
// If Cloudflare changes the checksum algorithm, update [0-9a-f]{8} to match the new format.
// https://developers.cloudflare.com/fundamentals/api/get-started/token-formats/
const CLOUDFLARE_TOKEN_PATTERN = /(?<!\p{L})(?<prefix>cfk|cfut|cfat)_[A-Za-z0-9]{40}[0-9a-f]{8}(?![A-Za-z0-9])/gu;

export const creator: SecretLintRuleCreator<Options> = {
    messages,
    meta: {
        id: "@secretlint/secretlint-rule-cloudflare",
        recommended: true,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/cloudflare.md",
        },
    },
    patterns: [
        {
            pattern: CLOUDFLARE_TOKEN_PATTERN,
            keywords: ["cfk_", "cfut_", "cfat_"],
            scope: "line",
            report(match, context) {
                const prefix = match.groups?.["prefix"] as CLOUDFLARE_TOKEN_TYPE | undefined;
                if (!prefix) {
                    return;
                }
                const allowedResults = matchPatterns(match.text, context.options.allows ?? []);
                if (allowedResults.length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t(messageIdMap[prefix], {
                        TOKEN: match.text,
                    }),
                    range: match.range,
                });
            },
        },
        {
            // Cloudflare Origin CA Key: "v1.0-" + 24 hex characters + "-" + 146 hex characters.
            // The official document says that the key always starts with "v1.0-".
            // The lengths are the same as the ones of Gitleaks.
            // https://developers.cloudflare.com/fundamentals/api/get-started/ca-keys/
            // https://github.com/gitleaks/gitleaks/blob/5f6ec56cfa6f8c67648d863582c7ae2f206d5c1c/cmd/generate/config/rules/cloudflare.go
            pattern: /(?<![\p{Alphabetic}0-9_])v1\.0-[a-f0-9]{24}-[a-f0-9]{146}(?![A-Za-z0-9_-])/gu,
            // "v1.0-" is also a part of a version such as "v1.0-beta".
            keywords: [{ keyword: "v1.0-", after: "[a-f0-9]{24,}" }],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("CLOUDFLARE_ORIGIN_CA_KEY", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
    ],
};
