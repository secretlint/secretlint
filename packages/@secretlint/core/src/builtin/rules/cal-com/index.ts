import type { SecretLintRuleCreator } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export const messages = {
    CAL_COM_API_KEY: {
        en: (props: { TOKEN: string }) => `found Cal.com API key: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `Cal.comのAPIキー: ${props.TOKEN} がみつかりました`,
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
        id: "@secretlint/secretlint-rule-cal-com",
        recommended: false,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/cal-com.md",
        },
    },
    patterns: [
        {
            // Cal.com API keys: "cal_live_" followed by 32 lowercase hexadecimal characters.
            // The official source has only the prefix. The length is the same as real files in public repositories, and as the pattern of Betterleaks.
            // https://cal.com/docs/llms-full.txt
            pattern: /(?<![\p{Alphabetic}0-9_])cal_live_[a-f0-9]{32}(?![A-Za-z0-9_])/gu,
            keywords: ["cal_live_"],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("CAL_COM_API_KEY", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
    ],
};
