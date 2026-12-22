import type { SecretLintRuleCreator } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export const messages = {
    TERRAFORM_CLOUD_API_TOKEN: {
        en: (props: { TOKEN: string }) => `found HCP Terraform API token: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `HCP TerraformのAPIトークン: ${props.TOKEN} がみつかりました`,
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
        id: "@secretlint/secretlint-rule-terraform-cloud",
        recommended: false,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/terraform-cloud.md",
        },
    },
    patterns: [
        {
            // HCP Terraform (Terraform Cloud), Terraform Enterprise, and Vagrant Cloud API tokens: 14 characters + ".atlasv1." + 67 characters
            // The example in the API document has this shape.
            // https://developer.hashicorp.com/vagrant/vagrant-cloud/api/v1
            // https://developer.hashicorp.com/terraform/cloud-docs/api-docs/user-tokens
            pattern: /(?<![A-Za-z0-9])[A-Za-z0-9]{14}\.atlasv1\.[A-Za-z0-9_-]{60,70}(?![A-Za-z0-9_-])/g,
            keywords: [".atlasv1."],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("TERRAFORM_CLOUD_API_TOKEN", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
    ],
};
