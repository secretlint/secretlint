import type { SecretLintRuleCreator } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export const messages = {
    DEVCYCLE_SERVER_SDK_KEY: {
        en: (props: { TOKEN: string }) => `found DevCycle server SDK key: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `DevCycleのサーバーSDKキー: ${props.TOKEN} がみつかりました`,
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
        id: "@secretlint/secretlint-rule-devcycle",
        recommended: false,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/devcycle.md",
        },
    },
    patterns: [
        {
            // DevCycle server SDK keys: "dvc_server_" followed by 20 to 80 characters of "[A-Za-z0-9_-]", with a digit or more.
            // The official source has only the prefix. The length starts at 20 to skip the short examples in documents.
            // https://docs.devcycle.com/llms-full.txt
            pattern:
                /(?<![\p{Alphabetic}0-9_])dvc_server_(?=[A-Za-z0-9_-]{0,79}\d)[A-Za-z0-9_-]{20,80}(?![A-Za-z0-9_-])/gu,
            keywords: ["dvc_server_"],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("DEVCYCLE_SERVER_SDK_KEY", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
    ],
};
