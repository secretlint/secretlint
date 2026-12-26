import type { SecretLintRuleCreator } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export const messages = {
    VAL_TOWN_API_TOKEN: {
        en: (props: { TOKEN: string }) => `found Val Town API token: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `Val TownのAPIトークン: ${props.TOKEN} がみつかりました`,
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
        id: "@secretlint/secretlint-rule-val-town",
        recommended: false,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/val-town.md",
        },
    },
    patterns: [
        {
            // Val Town API tokens: "vtwn_" followed by 20 to 80 characters of "[A-Za-z0-9_-]", with a digit or more.
            // The official source has only the prefix. The length is the same as real files in public repositories, and as the pattern of Betterleaks.
            // https://github.com/val-town/vt/blob/ee2b4f1100a3bf4aa739120a0eaeca94ae386d22/src/cmd/lib/config.ts
            pattern: /(?<![\p{Alphabetic}0-9_])vtwn_(?=[A-Za-z0-9_-]{0,79}\d)[A-Za-z0-9_-]{20,80}(?![A-Za-z0-9_-])/gu,
            keywords: ["vtwn_"],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("VAL_TOWN_API_TOKEN", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
    ],
};
