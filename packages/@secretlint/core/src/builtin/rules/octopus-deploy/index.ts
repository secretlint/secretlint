import type { SecretLintRuleCreator } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export const messages = {
    OCTOPUS_DEPLOY_API_KEY: {
        en: (props: { TOKEN: string }) => `found Octopus Deploy API key: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `Octopus DeployのAPIキー: ${props.TOKEN} がみつかりました`,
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
        id: "@secretlint/secretlint-rule-octopus-deploy",
        recommended: false,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/octopus-deploy.md",
        },
    },
    patterns: [
        {
            // Octopus Deploy API keys: "API-" followed by 26, 30, or 31 characters of "[A-Z0-9]".
            // The official source has only the prefix. The lengths are the same as the pattern of Betterleaks.
            // https://octopus.com/docs/llms-full.txt
            pattern: /(?<![\p{Alphabetic}0-9_-])API-(?:[A-Z0-9]{30,31}|[A-Z0-9]{26})(?![A-Za-z0-9_-])/gu,
            keywords: [{ keyword: "API-", after: "[A-Z0-9]{26,}" }],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("OCTOPUS_DEPLOY_API_KEY", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
    ],
};
