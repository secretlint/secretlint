import type { SecretLintRuleCreator } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export const messages = {
    CLOJARS_DEPLOY_TOKEN: {
        en: (props: { TOKEN: string }) => `found Clojars deploy token: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `Clojarsのデプロイトークン: ${props.TOKEN} がみつかりました`,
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
        id: "@secretlint/secretlint-rule-clojars",
        recommended: false,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/clojars.md",
        },
    },
    patterns: [
        {
            // Clojars deploy tokens: "CLOJARS_" followed by 60 lowercase hexadecimal characters.
            // https://github.com/clojars/clojars-web/blob/2252252a5f90f6d1bdbb112c9b29733131e9e09a/src/clojars/models/deploy_token.clj
            pattern: /(?<![\p{Alphabetic}0-9_])CLOJARS_[a-f0-9]{60}(?![A-Za-z0-9_])/gu,
            keywords: ["CLOJARS_"],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("CLOJARS_DEPLOY_TOKEN", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
    ],
};
