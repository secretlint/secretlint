import type { SecretLintRuleCreator } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export const messages = {
    FRAME_IO_API_TOKEN: {
        en: (props: { TOKEN: string }) => `found Frame.io API token: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `Frame.ioのAPIトークン: ${props.TOKEN} がみつかりました`,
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
        id: "@secretlint/secretlint-rule-frame-io",
        recommended: false,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/frame-io.md",
        },
    },
    patterns: [
        {
            // Frame.io API tokens: "fio-u-" followed by 64 characters of "[A-Za-z0-9_=-]".
            // The official source has only the prefix. The length is the same as the pattern of Betterleaks.
            // https://github.com/Frameio/python-frameio-client/blob/5255b3639c8fd32f5fb5c2d4eafee2b6001e9206/README.md
            pattern: /(?<![\p{Alphabetic}0-9_])fio-u-[A-Za-z0-9_=-]{64}(?![A-Za-z0-9_=-])/gu,
            keywords: ["fio-u-"],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("FRAME_IO_API_TOKEN", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
    ],
};
