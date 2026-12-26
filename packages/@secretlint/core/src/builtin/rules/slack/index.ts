import type { SecretLintRuleCreator } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export const messages = {
    SLACK_TOKEN: {
        en: (props: { TOKEN: string }) => `found slack token: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `Slackトークン: ${props.TOKEN} がみつかりました`,
    },
    IncomingWebhook: {
        en: (props: { URL: string }) => `found Slack Incoming Webhook: ${props.URL}`,
        ja: (props: { TOKEN: string }) => `SlackのIncoming Webhooks: ${props.TOKEN} がみつかりました`,
    },
    SLACK_ROTATION_TOKEN: {
        en: (props: { TOKEN: string }) => `found Slack token with rotation: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `Slackのローテーション用トークン: ${props.TOKEN} がみつかりました`,
    },
    SLACK_WORKFLOW_WEBHOOK: {
        en: (props: { URL: string }) => `found Slack workflow webhook: ${props.URL}`,
        ja: (props: { URL: string }) => `SlackのワークフローのWebhook: ${props.URL} がみつかりました`,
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
        id: "@secretlint/secretlint-rule-slack",
        recommended: true,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/slack.md",
        },
    },
    patterns: [
        {
            // Based on https://docs.cribl.io/docs/regexesyml
            // https://docs.slack.dev/authentication/tokens/
            // Bot user token strings begin with xoxb-
            // User token strings begin with xoxp-
            // App token strings begin with xapp-
            // Workspace access token strings begin with xoxa-2
            // Workspace refresh token strings begin with xoxr
            // A token is divided into sections separated by "-", and the final section is the secret.
            // The secret has 6, 10, or 32 or more characters.
            // The sections before the secret include an ID made of digits (a team ID, a user ID, and so on).
            // e.g. xoxb-{team id}-{bot id}-{secret}, xapp-{version}-{app id}-{id}-{secret}
            // Pattern: {prefix}-({version}-)?({section with a letter}-){0,2}{digits}-({section}-){0,4}{secret}
            // The digit section and the secret length keep words such as "xapp-le-kernel" out.
            // The sections before the digit section must contain a letter,
            // so that a section can be read in only one way.
            // The number and length of the sections are bounded,
            // so that each match attempt reads a bounded part of the line,
            // even on a line that repeats a prefix many times.
            pattern:
                /\b(?:xoxb|xoxp|xapp|xoxa|xoxo|xoxr)-(?:\d-)?(?:\d{0,39}[a-zA-Z][a-zA-Z0-9]{0,39}-){0,2}\d{2,40}-(?:[a-zA-Z0-9]{1,40}-){0,4}[a-zA-Z0-9]{6,}\b/g,
            keywords: ["xoxb-", "xoxp-", "xapp-", "xoxa-", "xoxo-", "xoxr-"],
            scope: "line",
            report(match, context) {
                const allowedResults = matchPatterns(match.text, context.options.allows ?? []);
                if (allowedResults.length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("SLACK_TOKEN", {
                        TOKEN: match.text,
                    }),
                    range: match.range,
                });
            },
        },
        {
            // Incoming Webhooks
            // Based on https://hooks.slack.com/TXXXXX/BXXXXX/XXXXXXXXXX
            // https://api.slack.com/messaging/webhooks
            pattern:
                /https:\/\/hooks\.slack\.com\/services\/T[a-zA-Z0-9]{1,40}\/B[a-zA-Z0-9]{1,40}\/[a-zA-Z0-9]{1,40}/gi,
            keywords: ["hooks.slack.com/services/"],
            scope: "line",
            report(match, context) {
                const allowedResults = matchPatterns(match.text, context.options.allows ?? []);
                if (allowedResults.length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("IncomingWebhook", {
                        URL: match.text,
                    }),
                    range: match.range,
                });
            },
        },
        {
            // Tokens of an app that uses token rotation, and app configuration tokens
            // Access token strings begin with xoxe.xoxb-1-, xoxe.xoxp-1-, or xoxe.xapp-1-, and refresh token strings begin with xoxe-1-
            // The official document does not show the length. The published examples have 143 to 166 characters after the version.
            // https://docs.slack.dev/authentication/using-token-rotation
            pattern: /(?<![\p{Alphabetic}0-9_.-])xoxe(?:\.xox[bp]|\.xapp)?-\d-[a-zA-Z0-9]{140,180}(?![a-zA-Z0-9_-])/gu,
            keywords: ["xoxe.xox", "xoxe.xapp-", "xoxe-"],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("SLACK_ROTATION_TOKEN", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
        {
            // Webhooks that start a workflow
            // "triggers" is the current form, and "workflows" is the form of the older Workflow Builder.
            // Slack says "Be sure to keep your request URL secure, as anyone with the link will have the ability to start your workflow".
            // https://slack.com/help/articles/360041352714
            // https://docs.slack.dev/tools/deno-slack-sdk/guides/creating-webhook-triggers
            pattern:
                /https:\/\/hooks\.slack\.com\/(?:triggers\/[TE][A-Z0-9]{6,14}\/\d{10,20}\/[a-f0-9]{32}|workflows\/[TE][A-Z0-9]{6,14}\/A[A-Z0-9]{6,14}\/\d{6,20}\/[a-zA-Z0-9]{16,40})(?![a-zA-Z0-9])/g,
            keywords: ["hooks.slack.com/triggers/", "hooks.slack.com/workflows/"],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("SLACK_WORKFLOW_WEBHOOK", { URL: match.text }),
                    range: match.range,
                });
            },
        },
    ],
};
