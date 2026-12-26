import type { SecretLintRuleCreator } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export const messages = {
    HUBSPOT_ACCESS_TOKEN: {
        en: (props: { TOKEN: string }) => `found HubSpot access token: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `HubSpotのアクセストークン: ${props.TOKEN} がみつかりました`,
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
        id: "@secretlint/secretlint-rule-hubspot",
        recommended: false,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/hubspot.md",
        },
    },
    patterns: [
        {
            // HubSpot access tokens: "pat-" followed by the region such as "na1", "-", and a UUID.
            // https://developers.hubspot.com/docs/llms-full.txt
            pattern:
                /(?<![\p{Alphabetic}0-9_-])pat-(?:na|eu|ap)\d-[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}(?![A-Za-z0-9_-])/gu,
            keywords: ["pat-na", "pat-eu", "pat-ap"],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("HUBSPOT_ACCESS_TOKEN", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
    ],
};
