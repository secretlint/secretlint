import type { SecretLintRuleCreator } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export const messages = {
    SONARQUBE_TOKEN: {
        en: (props: { TOKEN: string }) => `found SonarQube token: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) => `SonarQubeのトークン: ${props.TOKEN} がみつかりました`,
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
        id: "@secretlint/secretlint-rule-sonarqube",
        recommended: false,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/sonarqube.md",
        },
    },
    patterns: [
        {
            // SonarQube tokens: "squ_" (user), "sqp_" (project analysis), or "sqa_" (global analysis) + 40 hex characters.
            // https://github.com/SonarSource/sonarqube/blob/295562aacabb886f3d2a9a3088f954861df05fa9/server/sonar-webserver-auth/src/test/java/org/sonar/server/usertoken/TokenGeneratorImplTest.java
            // https://docs.sonarsource.com/sonarqube-server/latest/user-guide/managing-tokens/
            pattern: /(?<![\p{Alphabetic}0-9_])sq[upa]_[a-f0-9]{40}(?![\p{Alphabetic}0-9_])/gu,
            keywords: ["squ_", "sqp_", "sqa_"].map((keyword) => ({ keyword, after: "[a-f0-9]{40,}" })),
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("SONARQUBE_TOKEN", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
    ],
};
