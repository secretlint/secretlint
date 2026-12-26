import type { SecretLintRuleCreator } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export const messages = {
    PERSONA_API_KEY: {
        en: (props: { TOKEN: string }) => `found Persona API key: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `PersonaのAPIキー: ${props.TOKEN} がみつかりました`,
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
        id: "@secretlint/secretlint-rule-persona",
        recommended: false,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/persona.md",
        },
    },
    patterns: [
        {
            // Persona API keys: "persona_production_" or "persona_sandbox_" followed by 20 to 80 characters of "[A-Za-z0-9_-]", with a digit or more.
            // The official source has only the prefix. The length is the same as real files in public repositories, and as the pattern of Betterleaks.
            // https://docs.withpersona.com/api-keys
            pattern:
                /(?<![\p{Alphabetic}0-9_])persona_(?:production|sandbox)_(?=[A-Za-z0-9_-]{0,79}\d)[A-Za-z0-9_-]{20,80}(?![A-Za-z0-9_-])/gu,
            keywords: ["persona_production_", "persona_sandbox_"],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("PERSONA_API_KEY", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
    ],
};
