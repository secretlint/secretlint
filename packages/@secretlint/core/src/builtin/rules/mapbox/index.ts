import type { SecretLintRuleCreator } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export const messages = {
    MAPBOX_SECRET_ACCESS_TOKEN: {
        en: (props: { TOKEN: string }) => `found Mapbox secret access token: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `Mapboxのシークレットアクセストークン: ${props.TOKEN} がみつかりました`,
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
        id: "@secretlint/secretlint-rule-mapbox",
        recommended: false,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/mapbox.md",
        },
    },
    patterns: [
        {
            // Mapbox secret access tokens: "sk." + a base64url payload that starts with {"u":" + "." + 22 characters.
            // A public token ("pk.") is for web pages, so it is not reported.
            // https://docs.mapbox.com/help/glossary/access-token/
            // https://docs.github.com/en/code-security/secret-scanning/introduction/supported-secret-scanning-patterns
            pattern: /(?<![\p{Alphabetic}0-9_])sk\.eyJ1Ijoi[A-Za-z0-9_-]{15,300}\.[A-Za-z0-9_-]{22}(?![A-Za-z0-9_-])/gu,
            keywords: ["sk.eyJ1Ijoi"],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("MAPBOX_SECRET_ACCESS_TOKEN", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
    ],
};
