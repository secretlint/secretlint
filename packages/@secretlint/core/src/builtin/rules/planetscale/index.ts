import type { SecretLintRuleCreator } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export const messages = {
    PLANETSCALE_TOKEN: {
        en: (props: { TOKEN: string }) => `found PlanetScale token: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `PlanetScaleのトークン: ${props.TOKEN} がみつかりました`,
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
        id: "@secretlint/secretlint-rule-planetscale",
        recommended: false,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/planetscale.md",
        },
    },
    patterns: [
        {
            // PlanetScale service tokens ("pscale_tkn_"), OAuth tokens ("pscale_oauth_"), and database passwords ("pscale_pw_") + 32 to 64 characters.
            // The official source has the prefixes. The published values have 43 characters after the prefix.
            // https://github.com/planetscale/cli/blob/b8c3c30b720a6266e891c373e6ecc2bc4d027734/internal/config/config.go
            // https://docs.github.com/en/code-security/secret-scanning/introduction/supported-secret-scanning-patterns
            pattern:
                /(?<![\p{Alphabetic}0-9_])pscale_(?:tkn|oauth|pw)_[A-Za-z0-9_.-]{31,63}[A-Za-z0-9_-](?![A-Za-z0-9_-])/gu,
            keywords: ["pscale_tkn_", "pscale_oauth_", "pscale_pw_"],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("PLANETSCALE_TOKEN", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
    ],
};
