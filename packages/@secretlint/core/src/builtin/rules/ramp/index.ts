import type { SecretLintRuleCreator } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export const messages = {
    RAMP_CLIENT_SECRET: {
        en: (props: { TOKEN: string }) => `found Ramp client secret: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `Rampのクライアントシークレット: ${props.TOKEN} がみつかりました`,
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
        id: "@secretlint/secretlint-rule-ramp",
        recommended: false,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/ramp.md",
        },
    },
    patterns: [
        {
            // Ramp client secrets: "ramp_sec_" followed by 48 alphanumeric characters.
            // The official source has only the prefix. The length is the same as the pattern of Betterleaks.
            // https://github.com/ramp-public/ramp-cli/blob/8dd234a5628550c95164321526528571e1e34a7a/tests/test_agent_create.py
            pattern: /(?<![\p{Alphabetic}0-9_])ramp_sec_[A-Za-z0-9]{48}(?![A-Za-z0-9_])/gu,
            keywords: ["ramp_sec_"],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("RAMP_CLIENT_SECRET", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
    ],
};
