import type { SecretLintRuleCreator } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export const messages = {
    TELNYX_API_KEY: {
        en: (props: { TOKEN: string }) => `found Telnyx API key: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `TelnyxのAPIキー: ${props.TOKEN} がみつかりました`,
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
        id: "@secretlint/secretlint-rule-telnyx",
        recommended: false,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/telnyx.md",
        },
    },
    patterns: [
        {
            // Telnyx API keys: "KEY" and 32 uppercase hexadecimal characters, "_", and 22 alphanumeric characters.
            // "KEY" and the hexadecimal characters without the rest are the ID of the key, and are not reported.
            // The length is the same as real files in public repositories, and as the pattern of Betterleaks.
            // https://github.com/team-telnyx/telnyx-code-examples/blob/ec1a15eea44f4017a12565f3e9cfe6ff4f33b358/shipment-agent/README.md
            pattern: /(?<![\p{Alphabetic}0-9_])KEY[A-F0-9]{32}_[A-Za-z0-9]{22}(?![A-Za-z0-9_])/gu,
            keywords: [{ keyword: "KEY", after: "[A-F0-9]{32,}" }],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("TELNYX_API_KEY", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
    ],
};
