import type { SecretLintRuleCreator } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export const messages = {
    ANTHROPIC_API_KEY: {
        en: (props: { KEY: string }) => `found Anthropic Claude API key: ${props.KEY}`,
        ja: (props: { KEY: string }) => `Anthropic Claude API キー: ${props.KEY} がみつかりました`,
    },
    ANTHROPIC_ADMIN_API_KEY: {
        en: (props: { KEY: string }) => `found Anthropic Admin API key: ${props.KEY}`,
        ja: (props: { KEY: string }) => `Anthropic Admin API キー: ${props.KEY} がみつかりました`,
    },
    ANTHROPIC_OAUTH_TOKEN: {
        en: (props: { TOKEN: string }) => `found Anthropic OAuth token: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `AnthropicのOAuthトークン: ${props.TOKEN} がみつかりました`,
    },
    ANTHROPIC_OAUTH_CLIENT_SECRET: {
        en: (props: { SECRET: string }) => `found Anthropic OAuth client secret: ${props.SECRET}`,
        ja: (props: { SECRET: string }) => `AnthropicのOAuthクライアントシークレット: ${props.SECRET} がみつかりました`,
    },
};

export type Options = {
    /**
     * Define allow pattern written by RegReg-like strings
     * See https://github.com/textlint/regexp-string-matcher#regexp-like-string
     **/
    allows?: string[];
};

export const creator: SecretLintRuleCreator<Options> = {
    messages,
    meta: {
        id: "@secretlint/secretlint-rule-anthropic",
        recommended: true,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/anthropic.md",
        },
    },
    patterns: [
        {
            // Anthropic Claude API keys patterns:
            // - sk-ant-api03-... (original format) - 13 chars prefix
            // - sk-ant-api04-... (newer format) - 13 chars prefix
            // Example format: sk-ant-api03-<93 base64url chars>AA (108 chars total)
            // Breakdown: prefix(13) + middle(93) + suffix(2) = 108 chars
            // Pattern: sk-ant-api0[3-4]- + base64-like characters (exactly 93 chars) + ending with AA
            // https://docs.anthropic.com/en/api/overview
            // https://docs.anthropic.com/en/api/admin-api/apikeys/get-api-key
            // https://docs.gitguardian.com/secrets-detection/secrets-detection-engine/detectors/specifics/claude_api_key
            pattern: /(?<!\p{L})sk-ant-api0\d-[A-Za-z0-9_-]{90,128}AA(?![A-Za-z0-9_-])/gu,
            keywords: ["sk-ant-api0"],
            scope: "line",
            report(match, context) {
                const allowedResults = matchPatterns(match.text, context.options.allows ?? []);
                if (allowedResults.length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("ANTHROPIC_API_KEY", {
                        KEY: match.text,
                    }),
                    range: match.range,
                });
            },
        },
        {
            // Anthropic Admin API keys: "sk-ant-admin01-" + 93 base64url characters + "AA".
            // The official document only says that the key starts with "sk-ant-admin".
            // The length is the same as the one of the API keys above, and GitHub secret scanning supports the key (anthropic_admin_api_key).
            // https://platform.claude.com/docs/en/manage-claude/admin-api
            // https://github.com/gitleaks/gitleaks/blob/5f6ec56cfa6f8c67648d863582c7ae2f206d5c1c/cmd/generate/config/rules/anthropic.go
            pattern: /(?<!\p{L})sk-ant-admin\d{2}-[A-Za-z0-9_-]{90,128}AA(?![A-Za-z0-9_-])/gu,
            keywords: ["sk-ant-admin"],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("ANTHROPIC_ADMIN_API_KEY", { KEY: match.text }),
                    range: match.range,
                });
            },
        },
        {
            // Anthropic OAuth access tokens ("sk-ant-oat01-") and refresh tokens ("sk-ant-ort01-"), such as the ones of Claude Code: 93 base64url characters + "AA".
            // The official document says "sk-ant-oat01-". The length and "AA" are the same as the ones of the API keys above.
            // GitHub secret scanning supports both (anthropic_oauth_access_token, anthropic_oauth_refresh_token).
            // https://platform.claude.com/docs/en/manage-claude/wif-reference
            pattern: /(?<!\p{L})sk-ant-o[ar]t\d{2}-[A-Za-z0-9_-]{90,128}AA(?![A-Za-z0-9_-])/gu,
            keywords: ["sk-ant-oat", "sk-ant-ort"],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("ANTHROPIC_OAUTH_TOKEN", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
        {
            // Anthropic OAuth client secrets: "sk-ant-ocs01-" + 93 base64url characters + "AA".
            // The official document does not have the format. It was checked with a revoked secret that the Claude Console created.
            // GitHub secret scanning supports it (anthropic_oauth_client_secret).
            // https://platform.claude.com/docs/en/manage-claude/oauth-apps/sign-in-with-claude-setup
            pattern: /(?<!\p{L})sk-ant-ocs\d{2}-[A-Za-z0-9_-]{90,128}AA(?![A-Za-z0-9_-])/gu,
            keywords: ["sk-ant-ocs"],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("ANTHROPIC_OAUTH_CLIENT_SECRET", { SECRET: match.text }),
                    range: match.range,
                });
            },
        },
    ],
};
