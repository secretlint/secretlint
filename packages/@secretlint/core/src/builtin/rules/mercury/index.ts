import type { SecretLintRuleCreator } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export const messages = {
    MERCURY_API_TOKEN: {
        en: (props: { TOKEN: string }) => `found Mercury API token: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `MercuryのAPIトークン: ${props.TOKEN} がみつかりました`,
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
        id: "@secretlint/secretlint-rule-mercury",
        recommended: false,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/mercury.md",
        },
    },
    patterns: [
        {
            // Mercury API tokens: "mercury_production_" followed by a type of the token, "_", 40 to 50 alphanumeric characters, and "_yrucrem".
            // The official source has only the prefix. The length is the same as the pattern of Betterleaks.
            // https://docs.mercury.com/docs/getting-started
            pattern:
                /(?<![\p{Alphabetic}0-9_])mercury_production_[a-z]{3,6}_[A-Za-z0-9]{40,50}_yrucrem(?![A-Za-z0-9_])/gu,
            keywords: ["mercury_production_"],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("MERCURY_API_TOKEN", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
    ],
};
