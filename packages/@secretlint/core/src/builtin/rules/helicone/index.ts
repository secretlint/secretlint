import type { SecretLintRuleCreator } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export const messages = {
    HELICONE_API_KEY: {
        en: (props: { TOKEN: string }) => `found Helicone API key: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `HeliconeのAPIキー: ${props.TOKEN} がみつかりました`,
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
        id: "@secretlint/secretlint-rule-helicone",
        recommended: false,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/helicone.md",
        },
    },
    patterns: [
        {
            // Helicone API keys: "sk-helicone-" followed by 4 groups of 7 characters of "[a-z0-9]".
            // "proxy-", "eu-", and "rl-" can follow the prefix.
            // The official source has only the prefix. The length is the same as the pattern of Betterleaks.
            // https://docs.helicone.ai/llms-full.txt
            pattern:
                /(?<![\p{Alphabetic}0-9_-])sk-helicone-(?:proxy-|(?:eu-)?(?:rl-)?)(?:[a-z0-9]{7}-){3}[a-z0-9]{7}(?![A-Za-z0-9_-])/gu,
            keywords: ["sk-helicone-"],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("HELICONE_API_KEY", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
    ],
};
