import type { SecretLintRuleCreator } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export const messages = {
    CONVEX_DEPLOY_KEY: {
        en: (props: { TOKEN: string }) => `found Convex deploy key: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `Convexのデプロイキー: ${props.TOKEN} がみつかりました`,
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
        id: "@secretlint/secretlint-rule-convex",
        recommended: false,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/convex.md",
        },
    },
    patterns: [
        {
            // Convex deploy keys: the type such as "prod", the name of the deployment or the project, "|", and Base64 that starts with "eyJ".
            // https://docs.convex.dev/cli/deploy-key-types
            pattern:
                /(?<![\p{Alphabetic}0-9_-])(?:(?:dev|prod):[a-z0-9-]{2,63}|(?:project|preview):[a-z0-9-]{1,63}:[a-z0-9-]{1,63})\|eyJ[A-Za-z0-9+/_-]{24,1024}={0,2}(?![A-Za-z0-9+/=_-])/gu,
            keywords: ["|eyJ"],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("CONVEX_DEPLOY_KEY", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
    ],
};
