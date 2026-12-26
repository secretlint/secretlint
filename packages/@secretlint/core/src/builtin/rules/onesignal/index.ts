import type { SecretLintRuleCreator } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export const messages = {
    ONESIGNAL_API_KEY: {
        en: (props: { TOKEN: string }) => `found OneSignal API key: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `OneSignalのAPIキー: ${props.TOKEN} がみつかりました`,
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
        id: "@secretlint/secretlint-rule-onesignal",
        recommended: false,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/onesignal.md",
        },
    },
    patterns: [
        {
            // OneSignal API keys: "os_v2_app_" (app) or "os_v2_org_" (organization) followed by 103 characters of lowercase Base32.
            // The official source has only the prefix. The length is the same as real files in public repositories, and as the pattern of Betterleaks.
            // https://documentation.onesignal.com/llms-full.txt
            pattern: /(?<![\p{Alphabetic}0-9_])os_v2_(?:app|org)_[a-z2-7]{103}(?![A-Za-z0-9_])/gu,
            keywords: ["os_v2_app_", "os_v2_org_"],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("ONESIGNAL_API_KEY", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
    ],
};
