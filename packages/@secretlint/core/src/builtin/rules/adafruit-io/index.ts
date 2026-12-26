import type { SecretLintRuleCreator } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export const messages = {
    ADAFRUIT_IO_KEY: {
        en: (props: { TOKEN: string }) => `found Adafruit IO key: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `Adafruit IOのキー: ${props.TOKEN} がみつかりました`,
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
        id: "@secretlint/secretlint-rule-adafruit-io",
        recommended: false,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/adafruit-io.md",
        },
    },
    patterns: [
        {
            // Adafruit IO keys: "aio_" followed by 28 alphanumeric characters.
            // GitHub secret scanning supports this token, but its list has no format. The format is the same as real files in public repositories, and as the pattern of TruffleHog.
            // https://docs.github.com/en/code-security/reference/secret-security/supported-secret-scanning-patterns
            pattern: /(?<![\p{Alphabetic}0-9_])aio_[A-Za-z0-9]{28}(?![A-Za-z0-9_])/gu,
            keywords: [{ keyword: "aio_", after: "[A-Za-z0-9]{28,}" }],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("ADAFRUIT_IO_KEY", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
    ],
};
