import type { SecretLintRuleCreator } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export const messages = {
    NVIDIA_API_KEY: {
        en: (props: { TOKEN: string }) => `found NVIDIA API key: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `NVIDIAのAPIキー: ${props.TOKEN} がみつかりました`,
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
        id: "@secretlint/secretlint-rule-nvidia",
        recommended: false,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/nvidia.md",
        },
    },
    patterns: [
        {
            // NVIDIA API keys: "nvapi-" followed by 60 to 70 characters of "[A-Za-z0-9_-]".
            // The official source has only the prefix. The length is the same as real files in public repositories, and as the pattern of Betterleaks.
            // https://docs.api.nvidia.com/ngc/docs/2-authorization
            pattern: /(?<![\p{Alphabetic}0-9_])nvapi-[A-Za-z0-9_-]{60,70}(?![A-Za-z0-9_-])/gu,
            keywords: ["nvapi-"],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("NVIDIA_API_KEY", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
    ],
};
