import type { SecretLintRuleCreator } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export const messages = {
    WAKATIME_API_KEY: {
        en: (props: { TOKEN: string }) => `found WakaTime API key: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `WakaTimeのAPIキー: ${props.TOKEN} がみつかりました`,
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
        id: "@secretlint/secretlint-rule-wakatime",
        recommended: false,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/wakatime.md",
        },
    },
    patterns: [
        {
            // WakaTime API keys: "waka_" followed by a UUID. The client of WakaTime accepts uppercase digits too.
            // https://github.com/wakatime/browser-wakatime/blob/c8ff484f00c87bbf79f06b91ffac201328cb1da4/src/utils/apiKey.ts
            pattern:
                /(?<![\p{Alphabetic}0-9_])waka_[A-Fa-f0-9]{8}-[A-Fa-f0-9]{4}-[A-Fa-f0-9]{4}-[A-Fa-f0-9]{4}-[A-Fa-f0-9]{12}(?![A-Za-z0-9_-])/gu,
            keywords: ["waka_"],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("WAKATIME_API_KEY", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
    ],
};
