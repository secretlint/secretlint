import type { SecretLintRuleCreator } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export const messages = {
    AGE_SECRET_KEY: {
        en: (props: { TOKEN: string }) => `found age secret key: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `ageの秘密鍵: ${props.TOKEN} がみつかりました`,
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
        id: "@secretlint/secretlint-rule-age",
        recommended: false,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/age.md",
        },
    },
    patterns: [
        {
            // age identities (private keys): "AGE-SECRET-KEY-1" or "AGE-SECRET-KEY-PQ-1" + 58 characters of Bech32.
            // A recipient ("age1") is a public key, so it is not reported.
            // https://github.com/C2SP/C2SP/blob/036496465e60816d209d67dbf550e5f3d7c79d81/age.md
            pattern: /(?<![\p{Alphabetic}0-9_])AGE-SECRET-KEY-(?:PQ-)?1[AC-HJ-NP-Z02-9]{58}(?![\p{Alphabetic}0-9_])/gu,
            keywords: ["AGE-SECRET-KEY-"],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("AGE_SECRET_KEY", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
    ],
};
