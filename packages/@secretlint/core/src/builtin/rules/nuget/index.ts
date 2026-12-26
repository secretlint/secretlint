import type { SecretLintRuleCreator } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export const messages = {
    NUGET_API_KEY: {
        en: (props: { TOKEN: string }) => `found NuGet API key: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `NuGetのAPIキー: ${props.TOKEN} がみつかりました`,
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
        id: "@secretlint/secretlint-rule-nuget",
        recommended: false,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/nuget.md",
        },
    },
    patterns: [
        {
            // NuGet API keys: "oy2" followed by 43 characters of lowercase Base32.
            // The fourth character is from "a" to "p", because the key starts with fixed bits.
            // https://github.com/NuGet/NuGetGallery/blob/e7340a6efd1b81e20fbd6d1406575009b6685d80/src/NuGetGallery.Services/Authentication/ApiKeyV4.cs
            pattern: /(?<![\p{Alphabetic}0-9_])oy2[a-p][a-z2-7]{42}(?![A-Za-z0-9_])/gu,
            keywords: [{ keyword: "oy2", after: "[a-z2-7]{43,}" }],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("NUGET_API_KEY", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
    ],
};
