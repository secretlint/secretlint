import type { SecretLintRuleCreator } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export const messages = {
    DOCKER_PERSONAL_ACCESS_TOKEN: {
        en: (props: { TOKEN: string }) => `found Docker Personal Access Token: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `Docker Personal Access Token: ${props.TOKEN} がみつかりました`,
    },
    DOCKER_ORGANIZATION_ACCESS_TOKEN: {
        en: (props: { TOKEN: string }) => `found Docker Organization Access Token: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `Docker Organization Access Token: ${props.TOKEN} がみつかりました`,
    },
    DOCKER_SWARM_UNLOCK_KEY: {
        en: (props: { KEY: string }) => `found Docker Swarm unlock key: ${props.KEY}`,
        ja: (props: { KEY: string }) => `Docker Swarmのロック解除キー: ${props.KEY} がみつかりました`,
    },
};

/**
 * Examples in the official documents. Many repositories have a copy of them.
 * https://docs.docker.com/engine/swarm/swarm_manager_locking/
 * https://docs.docker.com/reference/api/engine/
 */
const DOCKER_SWARM_UNLOCK_KEY_EXAMPLES = [
    "SWMKEY-1-+MrE8NgAyKj5r3NcR4FiQMdgu+7W72urH0EZeSmP/0Y",
    "SWMKEY-1-8jDgbUNlJtUe5P/lcr9IXGVxqZpZUXPzd+qzcGp4ZYA",
    "SWMKEY-1-WuYH/IX284+lRcXuoVf38viIDK3HJEKY13MIHX+tTt8",
    "SWMKEY-1-7c37Cc8654o6p38HnroywCi19pllOnGtbdZEgtKxZu8",
];

export type Options = {
    /**
     * Define allow pattern written by RegExp-like strings
     * See https://github.com/textlint/regexp-string-matcher#regexp-like-string
     */
    allows?: string[];
};

export const creator: SecretLintRuleCreator<Options> = {
    messages,
    meta: {
        id: "@secretlint/secretlint-rule-docker",
        recommended: true,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/docker.md",
        },
    },
    patterns: [
        {
            // Docker Personal Access Token
            // Prefix: dckr_pat_ followed by exactly 27 alphanumeric, underscore, or hyphen characters
            // Reference: https://docs.docker.com/security/access-tokens/
            // Reference: https://github.com/trufflesecurity/trufflehog/blob/569617c80dc8c8d805d229e3cf1ef3db4f930c5a/pkg/detectors/dockerhub/v2/dockerhub.go
            pattern: /(?<!\p{L})dckr_pat_[a-zA-Z0-9_-]{27}(?![a-zA-Z0-9_-])/gu,
            keywords: ["dckr_pat_"],
            scope: "line",
            report(match, context) {
                const allowedResults = matchPatterns(match.text, context.options.allows ?? []);
                if (allowedResults.length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("DOCKER_PERSONAL_ACCESS_TOKEN", {
                        TOKEN: match.text,
                    }),
                    range: match.range,
                });
            },
        },
        {
            // Docker Organization Access Token
            // Prefix: dckr_oat_ followed by 27 to 32 alphanumeric, underscore, or hyphen characters
            // The example in the Docker Hub API reference and docker/portcullis have 27 characters, and other scanners expect 32 characters.
            // https://docs.docker.com/reference/api/hub/latest/
            // https://github.com/docker/portcullis/blob/95d9261a8867185d060291837f681578324a3a53/rules.go
            pattern: /(?<!\p{L})dckr_oat_[a-zA-Z0-9_-]{27,32}(?![a-zA-Z0-9_-])/gu,
            keywords: ["dckr_oat_"],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("DOCKER_ORGANIZATION_ACCESS_TOKEN", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
        {
            // Docker Swarm unlock keys: "SWMKEY-1-" + 32 bytes of Base64 without the padding (43 characters).
            // https://github.com/moby/swarmkit/blob/5a153c10ff93ccf6546e1c35c8542c9e2172ec14/manager/encryption/encryption.go
            // https://docs.docker.com/engine/swarm/swarm_manager_locking/
            pattern: /(?<![\p{Alphabetic}0-9_-])SWMKEY-1-[A-Za-z0-9+/]{43}(?![A-Za-z0-9+/])/gu,
            keywords: ["SWMKEY-1-"],
            scope: "line",
            report(match, context) {
                if (DOCKER_SWARM_UNLOCK_KEY_EXAMPLES.includes(match.text)) {
                    return;
                }
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("DOCKER_SWARM_UNLOCK_KEY", { KEY: match.text }),
                    range: match.range,
                });
            },
        },
    ],
};
