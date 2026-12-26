import type { SecretLintRuleCreator } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export const messages = {
    SETTLEMINT_ACCESS_TOKEN: {
        en: (props: { TOKEN: string }) => `found SettleMint access token: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `SettleMintのアクセストークン: ${props.TOKEN} がみつかりました`,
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
        id: "@secretlint/secretlint-rule-settlemint",
        recommended: false,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/settlemint.md",
        },
    },
    patterns: [
        {
            // SettleMint access tokens: "sm_pat_" (personal), "sm_sat_" (service), or "sm_aat_" (application) followed by 16 alphanumeric characters.
            // The official source has only the prefix. The length is the same as the pattern of Betterleaks.
            // https://github.com/settlemint/sdk/blob/6232a2479f20d5801d4fcb40733a70aaced6c50a/sdk/cli/src/prompts/pat.prompt.ts
            pattern: /(?<![\p{Alphabetic}0-9_])sm_(?:pat|sat|aat)_[A-Za-z0-9]{16}(?![A-Za-z0-9_])/gu,
            keywords: ["sm_pat_", "sm_sat_", "sm_aat_"],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("SETTLEMINT_ACCESS_TOKEN", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
    ],
};
