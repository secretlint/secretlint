import type { SecretLintRuleCreator } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export const messages = {
    MONGODB_ATLAS_SERVICE_ACCOUNT_SECRET: {
        en: (props: { TOKEN: string }) => `found MongoDB Atlas service account secret: ${props.TOKEN}`,
        ja: (props: { TOKEN: string }) =>
            `MongoDB Atlasのサービスアカウントのシークレット: ${props.TOKEN} がみつかりました`,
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
        id: "@secretlint/secretlint-rule-mongodb-atlas",
        recommended: false,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/mongodb-atlas.md",
        },
    },
    patterns: [
        {
            // MongoDB Atlas service account secrets: "mdb_sa_sk_" + 40 characters.
            // The client ID ("mdb_sa_id_") is not a secret, so it is not reported.
            // https://github.com/mongodb/docs/blob/119e96960e66dada57cf692ae258b2aadc0d55c3/content/atlas-operator/current/source/ak8so-service-accounts.txt
            // https://www.mongodb.com/docs/atlas/api/service-accounts-overview/
            pattern: /(?<![\p{Alphabetic}0-9_])mdb_sa_sk_[A-Za-z0-9_-]{40}(?![A-Za-z0-9_-])/gu,
            keywords: ["mdb_sa_sk_"],
            scope: "line",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("MONGODB_ATLAS_SERVICE_ACCOUNT_SECRET", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
    ],
};
