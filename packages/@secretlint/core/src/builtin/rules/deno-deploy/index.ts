import type { SecretLintRuleCreator } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export const messages = {
    DENO_DEPLOY_ACCESS_TOKEN: {
        en: (props: { TOKEN: string }) => `found Deno Deploy access token: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `Deno Deployのアクセストークン: ${props.TOKEN} がみつかりました`,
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
        id: "@secretlint/secretlint-rule-deno-deploy",
        recommended: false,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/deno-deploy.md",
        },
    },
    patterns: [
        {
            // Deno Deploy access tokens: "ddp_" (personal), "ddo_" (organization), or "ddw_" (temporary) followed by 36 alphanumeric characters.
            // The official source has only "ddp_". GitHub secret scanning supports the three types. The length is the same as real files in public repositories, and as the pattern of TruffleHog.
            // https://github.com/denoland/deploy-cli/blob/fa62060cdebf5d38e37175dc4c9d37516d665212/AGENTS.md
            pattern: /(?<![\p{Alphabetic}0-9_])dd[pow]_[A-Za-z0-9]{36}(?![A-Za-z0-9_])/gu,
            keywords: [
                { keyword: "ddp_", after: "[A-Za-z0-9]{36,}" },
                { keyword: "ddo_", after: "[A-Za-z0-9]{36,}" },
                { keyword: "ddw_", after: "[A-Za-z0-9]{36,}" },
            ],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("DENO_DEPLOY_ACCESS_TOKEN", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
    ],
};
