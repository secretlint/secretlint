import type { SecretLintRuleCreator } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export const messages = {
    LOOPS_API_KEY: {
        en: (props: { TOKEN: string }) => `found Loops API key: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `LoopsのAPIキー: ${props.TOKEN} がみつかりました`,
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
        id: "@secretlint/secretlint-rule-loops",
        recommended: false,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/loops.md",
        },
    },
    patterns: [
        {
            // Loops API keys: "loops_ak_" followed by 48 alphanumeric characters, "_", and 6 alphanumeric characters.
            // https://loops.so/docs/llms-full.txt
            pattern: /(?<![\p{Alphabetic}0-9_])loops_ak_[A-Za-z0-9]{48}_[A-Za-z0-9]{6}(?![A-Za-z0-9_])/gu,
            keywords: ["loops_ak_"],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("LOOPS_API_KEY", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
    ],
};
