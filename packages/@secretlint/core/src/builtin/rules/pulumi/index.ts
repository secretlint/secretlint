import type { SecretLintRuleCreator } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export const messages = {
    PULUMI_ACCESS_TOKEN: {
        en: (props: { TOKEN: string }) => `found Pulumi access token: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `Pulumiのアクセストークン: ${props.TOKEN} がみつかりました`,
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
        id: "@secretlint/secretlint-rule-pulumi",
        recommended: false,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/pulumi.md",
        },
    },
    patterns: [
        {
            // Pulumi access tokens: "pul-" followed by 40 lowercase hexadecimal characters.
            // https://www.pulumi.com/blog/github-token-scanning-service/
            pattern: /(?<![\p{Alphabetic}0-9_])pul-[a-f0-9]{40}(?![A-Za-z0-9_-])/gu,
            keywords: [{ keyword: "pul-", after: "[a-f0-9]{40,}" }],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("PULUMI_ACCESS_TOKEN", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
    ],
};
