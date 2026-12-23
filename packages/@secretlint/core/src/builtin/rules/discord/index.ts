import type { SecretLintRuleCreator } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export const messages = {
    DISCORD_WEBHOOK_URL: {
        en: (props: { TOKEN: string }) => `found Discord webhook URL: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `DiscordのWebhook URL: ${props.TOKEN} がみつかりました`,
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
        id: "@secretlint/secretlint-rule-discord",
        recommended: false,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/discord.md",
        },
    },
    patterns: [
        {
            // Discord webhook URLs: the ID and the token of the webhook. Anyone who has the URL can post to the channel.
            // https://docs.discord.com/developers/resources/webhook
            pattern:
                /https:\/\/(?:(?:canary|ptb)\.)?discord(?:app)?\.com\/api\/(?:v\d{1,2}\/)?webhooks\/\d{17,20}\/[A-Za-z0-9_-]{60,80}(?![A-Za-z0-9_-])/g,
            keywords: ["discord.com/api/", "discordapp.com/api/"],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("DISCORD_WEBHOOK_URL", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
    ],
};
