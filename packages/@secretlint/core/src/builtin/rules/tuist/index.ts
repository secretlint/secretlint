import type { SecretLintRuleCreator } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export const messages = {
    TUIST_ACCOUNT_TOKEN: {
        en: (props: { TOKEN: string }) => `found Tuist account token: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `Tuistのアカウントトークン: ${props.TOKEN} がみつかりました`,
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
        id: "@secretlint/secretlint-rule-tuist",
        recommended: false,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/tuist.md",
        },
    },
    patterns: [
        {
            // Tuist account tokens: "tuist_" followed by a UUID, "_", and Base64 of 20 bytes.
            // https://github.com/tuist/tuist/blob/06fb65510469eeb5e4b724e4051e0347c3d1d60d/server/lib/tuist/accounts.ex
            pattern:
                /(?<![\p{Alphabetic}0-9_])tuist_[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}_[A-Za-z0-9+/]{27}=(?![A-Za-z0-9+/=])/gu,
            keywords: [{ keyword: "tuist_", after: "[a-f0-9-]{36,}" }],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("TUIST_ACCOUNT_TOKEN", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
    ],
};
