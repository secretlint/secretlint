import type { SecretLintRuleCreator, SecretLintRulePattern, SecretLintRulePatternKeyword } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export const messages = {
    GITLAB_PERSONAL_ACCESS_TOKEN: {
        en: (props: { KEY: string }) => `found GitLab Personal Access Token: ${props.KEY}`,
        ja: (props: { KEY: string }) => `GitLab Personal Access Tokenが見つかりました: ${props.KEY}`,
    },
    GITLAB_OAUTH_APPLICATION_SECRET: {
        en: (props: { KEY: string }) => `found GitLab OAuth Application Secret: ${props.KEY}`,
        ja: (props: { KEY: string }) => `GitLab OAuth Application Secretが見つかりました: ${props.KEY}`,
    },
    GITLAB_DEPLOY_TOKEN: {
        en: (props: { KEY: string }) => `found GitLab Deploy Token: ${props.KEY}`,
        ja: (props: { KEY: string }) => `GitLab Deploy Tokenが見つかりました: ${props.KEY}`,
    },
    GITLAB_RUNNER_AUTHENTICATION_TOKEN: {
        en: (props: { KEY: string }) => `found GitLab Runner Authentication Token: ${props.KEY}`,
        ja: (props: { KEY: string }) => `GitLab Runner Authentication Tokenが見つかりました: ${props.KEY}`,
    },
    GITLAB_CI_JOB_TOKEN: {
        en: (props: { KEY: string }) => `found GitLab CI/CD Job Token: ${props.KEY}`,
        ja: (props: { KEY: string }) => `GitLab CI/CD Job Tokenが見つかりました: ${props.KEY}`,
    },
    GITLAB_PIPELINE_TRIGGER_TOKEN: {
        en: (props: { KEY: string }) => `found GitLab Pipeline Trigger Token: ${props.KEY}`,
        ja: (props: { KEY: string }) => `GitLab Pipeline Trigger Tokenが見つかりました: ${props.KEY}`,
    },
    GITLAB_FEED_TOKEN: {
        en: (props: { KEY: string }) => `found GitLab Feed Token: ${props.KEY}`,
        ja: (props: { KEY: string }) => `GitLab Feed Tokenが見つかりました: ${props.KEY}`,
    },
    GITLAB_INCOMING_MAIL_TOKEN: {
        en: (props: { KEY: string }) => `found GitLab Incoming Mail Token: ${props.KEY}`,
        ja: (props: { KEY: string }) => `GitLab Incoming Mail Tokenが見つかりました: ${props.KEY}`,
    },
    GITLAB_AGENT_TOKEN: {
        en: (props: { KEY: string }) => `found GitLab Agent for Kubernetes Token: ${props.KEY}`,
        ja: (props: { KEY: string }) => `GitLab Agent for Kubernetes Tokenが見つかりました: ${props.KEY}`,
    },
    GITLAB_SCIM_TOKEN: {
        en: (props: { KEY: string }) => `found GitLab SCIM Token: ${props.KEY}`,
        ja: (props: { KEY: string }) => `GitLab SCIM Tokenが見つかりました: ${props.KEY}`,
    },
    GITLAB_FEATURE_FLAGS_CLIENT_TOKEN: {
        en: (props: { KEY: string }) => `found GitLab Feature Flags Client Token: ${props.KEY}`,
        ja: (props: { KEY: string }) => `GitLab Feature Flags Client Tokenが見つかりました: ${props.KEY}`,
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
 * The tokens other than the personal access token
 * The prefixes are in https://docs.gitlab.com/security/tokens/#token-prefixes
 * The formats are the same as the ones that GitLab warns about, and as the code that creates the tokens.
 * - https://gitlab.com/gitlab-org/gitlab/-/blob/master/app/assets/javascripts/lib/utils/secret_detection_patterns.js
 * - https://gitlab.com/gitlab-org/gitlab/-/blob/master/lib/authn/token_field/generator/routable_token.rb
 * A routable token is "{base64url payload}.{version}.{length and checksum}". An older version has no ".{version}".
 */
const tokenTypes: { messageId: keyof typeof messages; keywords: SecretLintRulePatternKeyword[]; pattern: RegExp }[] = [
    {
        messageId: "GITLAB_OAUTH_APPLICATION_SECRET",
        keywords: ["gloas-"],
        pattern: /(?<!\p{L})gloas-[A-Za-z0-9_-]{64}(?![A-Za-z0-9_-])/gu,
    },
    {
        messageId: "GITLAB_DEPLOY_TOKEN",
        keywords: ["gldt-"],
        pattern: /(?<!\p{L})gldt-[A-Za-z0-9_-]{20}(?![A-Za-z0-9_-])/gu,
    },
    {
        // "glrt-" is a runner created in the UI, and "glrtr-" is a runner created with a registration token.
        // "t1_" and so on is the type of the runner.
        messageId: "GITLAB_RUNNER_AUTHENTICATION_TOKEN",
        keywords: ["glrt-", "glrtr-"],
        pattern:
            /(?<!\p{L})glrtr?-(?:t\d_)?(?:[A-Za-z0-9_-]{27,300}\.(?:[0-9a-z]{2}\.)?[0-9a-z]{9}|[A-Za-z0-9_-]{20})(?![A-Za-z0-9_-])/gu,
    },
    {
        messageId: "GITLAB_CI_JOB_TOKEN",
        keywords: ["glcbt-"],
        pattern: /(?<!\p{L})glcbt-[A-Za-z0-9]{1,5}_[A-Za-z0-9_-]{20}(?![A-Za-z0-9_-])/gu,
    },
    {
        messageId: "GITLAB_PIPELINE_TRIGGER_TOKEN",
        keywords: ["glptt-"],
        pattern: /(?<!\p{L})glptt-(?:[a-f0-9]{40}|[A-Za-z0-9_-]{20})(?![A-Za-z0-9_-])/gu,
    },
    {
        // The feed token of a user, or "{digest of the path}-{user id}" that is only for one feed
        messageId: "GITLAB_FEED_TOKEN",
        keywords: ["glft-"],
        pattern: /(?<!\p{L})glft-(?:[a-f0-9]{64}-\d{1,20}|[A-Za-z0-9_-]{20})(?![A-Za-z0-9_-])/gu,
    },
    {
        // A random 128-bit number in base 36, so it is 25 characters or a little shorter
        messageId: "GITLAB_INCOMING_MAIL_TOKEN",
        keywords: ["glimt-"],
        pattern: /(?<!\p{L})glimt-[a-z0-9]{23,25}(?![A-Za-z0-9_-])/gu,
    },
    {
        messageId: "GITLAB_AGENT_TOKEN",
        keywords: ["glagent-"],
        pattern:
            /(?<!\p{L})glagent-(?:[A-Za-z0-9_-]{27,300}\.(?:[0-9a-z]{2}\.)?[0-9a-z]{9}|[A-Za-z0-9_-]{50})(?![A-Za-z0-9_-])/gu,
    },
    {
        messageId: "GITLAB_SCIM_TOKEN",
        keywords: ["glsoat-"],
        pattern: /(?<!\p{L})glsoat-[A-Za-z0-9_-]{20}(?![A-Za-z0-9_-])/gu,
    },
    {
        messageId: "GITLAB_FEATURE_FLAGS_CLIENT_TOKEN",
        keywords: ["glffct-"],
        pattern: /(?<!\p{L})glffct-[A-Za-z0-9_-]{20}(?![A-Za-z0-9_-])/gu,
    },
];

export const creator: SecretLintRuleCreator<Options> = {
    messages,
    meta: {
        id: "@secretlint/secretlint-rule-gitlab",
        recommended: true,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/gitlab.md",
        },
    },
    patterns: [
        {
            // GitLab Personal Access Token
            // Prefix `glpat-` followed by 20–128 characters.
            // Standard PATs are a fixed 20 characters. Routable tokens extend up to ~38 characters with a dot-suffix.
            // - https://docs.gitlab.com/security/tokens/
            // - https://docs.github.com/en/code-security/secret-scanning/introduction/supported-secret-scanning-patterns
            pattern: /(?<!\p{L})glpat-[A-Za-z0-9_-]{20,128}(?![A-Za-z0-9_-])/gu,
            keywords: ["glpat-"],
            scope: "line",
            report(match, context) {
                const allowedResults = matchPatterns(match.text, context.options.allows ?? []);
                if (allowedResults.length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("GITLAB_PERSONAL_ACCESS_TOKEN", {
                        KEY: match.text,
                    }),
                    range: match.range,
                });
            },
        },
        ...tokenTypes.map(({ messageId, keywords, pattern }): SecretLintRulePattern<Options> => {
            return {
                pattern,
                keywords,
                scope: "line",
                report(match, context) {
                    if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                        return;
                    }
                    const t = context.createTranslator(messages);
                    context.report({
                        message: t(messageId, { KEY: match.text }),
                        range: match.range,
                    });
                },
            };
        }),
    ],
};
