import type { SecretLintRuleCreator } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export const messages = {
    CRATES_IO_API_TOKEN: {
        en: (props: { TOKEN: string }) => `found crates.io API token: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `crates.ioのAPIトークン: ${props.TOKEN} がみつかりました`,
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
        id: "@secretlint/secretlint-rule-crates-io",
        recommended: false,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/crates-io.md",
        },
    },
    patterns: [
        {
            // crates.io API tokens: "cio" + 32 characters of [A-Za-z0-9].
            // https://github.com/rust-lang/crates.io/blob/1abda44fb49d7d7a4a54dd66edebcc19222f5724/crates/crates_io_database/src/utils/token.rs
            // "cio" is short and is a part of many words, so the keyword has a guard.
            pattern: /(?<![\p{Alphabetic}0-9_])cio[A-Za-z0-9]{32}(?![\p{Alphabetic}0-9_])/gu,
            keywords: [{ keyword: "cio", after: "[A-Za-z0-9]{32,}" }],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("CRATES_IO_API_TOKEN", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
    ],
};
