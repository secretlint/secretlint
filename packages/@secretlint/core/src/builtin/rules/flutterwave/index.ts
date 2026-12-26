import type { SecretLintRuleCreator } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export const messages = {
    FLUTTERWAVE_SECRET_KEY: {
        en: (props: { TOKEN: string }) => `found Flutterwave secret key: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `Flutterwaveのシークレットキー: ${props.TOKEN} がみつかりました`,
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
        id: "@secretlint/secretlint-rule-flutterwave",
        recommended: false,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/flutterwave.md",
        },
    },
    patterns: [
        {
            // Flutterwave secret keys: "FLWSECK-" (live) or "FLWSECK_TEST-" (test) followed by 32 alphanumeric characters and "-X".
            // Live keys in public repositories have "-", 10 or 11 hexadecimal characters, and "vt" before "-X".
            // https://github.com/Flutterwave/PHP-v3/blob/1011c34b4015628fd9eefb081fe46b77f5fad2d6/README.md
            pattern:
                /(?<![\p{Alphabetic}0-9_])FLWSECK(?:_TEST)?-[A-Za-z0-9]{32}(?:-[a-f0-9]{10,11}vt)?-X(?![A-Za-z0-9_-])/gu,
            keywords: ["FLWSECK"],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("FLUTTERWAVE_SECRET_KEY", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
    ],
};
