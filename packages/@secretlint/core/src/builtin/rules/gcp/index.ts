import type {
    SecretLintRuleContext,
    SecretLintRuleCreator,
    SecretLintRuleMessageTranslate,
    SecretLintSourceCode,
} from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";
import { reportIfFoundPrivateKeyP12Format } from "./reportIfFoundPrivateKeyP12Format.js";
import { createAllowMatcher } from "./createAllowMatcher.js";
import { basename } from "../../path-util.js";

export const messages = {
    PrivateKeyP12: {
        en: (props: { FILE_NAME: string }) => `found GCP Service Account's private key(p12): ${props.FILE_NAME}`,
        ja: (props: { FILE_NAME: string }) => `GCPサービスアカウントの秘密鍵(p12) ${props.FILE_NAME} がみつかりました`,
    },
    PrivateKeyJSON: {
        en: (props: { FILE_NAME: string }) => `found GCP Service Account's private key(json): ${props.FILE_NAME}`,
        ja: (props: { FILE_NAME: string }) =>
            `GCPサービスアカウントの秘密鍵(json): ${props.FILE_NAME} がみつかりました`,
    },
};

export type Options = {
    /**
     * Define allow pattern written by RegReg-like strings
     * See https://github.com/textlint/regexp-string-matcher#regexp-like-string
     * @deprecated Use `allowPrivateKeyIds` for a JSON key, and `allowFileNames` for a `.p12` key
     **/
    allows?: string[];
    /**
     * Allow the JSON keys that have one of these `private_key_id`
     * An item is the whole ID, or a regular expression such as "/^98a.*$/"
     */
    allowPrivateKeyIds?: string[];
    /**
     * Allow the `.p12` keys that have one of these file names. It has no effect on a JSON key
     * An item is the whole file name, or a regular expression such as "/^test-.*\\.p12$/"
     */
    allowFileNames?: string[];
};

export type NormalizedOptions = {
    allows: string[];
    isAllowedPrivateKeyId: (privateKeyId: string) => boolean;
    isAllowedFileName: (fileName: string) => boolean;
};

function reportIfFoundPrivateKeyJSONFormat({
    source,
    options,
    context,
    t,
}: {
    source: SecretLintSourceCode;
    options: NormalizedOptions;
    context: SecretLintRuleContext;
    t: SecretLintRuleMessageTranslate<typeof messages>;
}) {
    // Skip parsing JSON if the content can not be a service account key, because JSON.parse is costly for large json files.
    // A key written with a unicode escape like "\u0070rivate_key_id" is not checked.
    // The key file that Google Cloud creates does not escape it, and "\u" is too common in source code to be a keyword.
    if (!source.content.includes("private_key_id")) {
        return;
    }
    try {
        const credentialObject = JSON.parse(source.content);
        // Private Key Pattern
        const PRIVATE_KEY_PATTERN = /-----BEGIN\s?(DSA|RSA|EC|PGP|OPENSSH)?\s?PRIVATE KEY/gm;
        const isGCPServiceAccountPrivateKeyJSON =
            "private_key_id" in credentialObject &&
            "private_key" in credentialObject &&
            PRIVATE_KEY_PATTERN.test(credentialObject["private_key"]);
        if (!isGCPServiceAccountPrivateKeyJSON) {
            return;
        }
        const privateKeyId = credentialObject["private_key_id"];
        if (typeof privateKeyId === "string" && options.isAllowedPrivateKeyId(privateKeyId)) {
            return;
        }
        // allows matches against key-specific values only. client_email is not used because it stays the same
        // across key rotations, so allowing it would hide newly issued keys for the same service account.
        const allowCandidates = [privateKeyId, credentialObject["private_key"]].filter(
            (value): value is string => typeof value === "string",
        );
        if (allowCandidates.some((value) => matchPatterns(value, options.allows).length > 0)) {
            return;
        }
        context.report({
            message: t("PrivateKeyJSON", {
                FILE_NAME: source.filePath ? basename(source.filePath) : "",
            }),
            range: [0, source.content.length],
        });
    } catch {
        // nope
    }
}

export const creator: SecretLintRuleCreator<Options> = {
    messages,
    meta: {
        id: "@secretlint/secretlint-rule-gcp",
        recommended: true,
        type: "scanner",
        supportedContentTypes: ["text", "binary"],
        // For text content: a service account key JSON has "private_key_id".
        // Keywords are not checked for binary content, so the rule always runs for a binary file.
        keywords: ["private_key_id"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/gcp.md",
        },
    },
    create(context, options) {
        const t = context.createTranslator(messages);
        // Invalid options throw here, outside of the try/catch for JSON.parse
        const normalizedOptions: NormalizedOptions = {
            allows: options?.allows ?? [],
            isAllowedPrivateKeyId: createAllowMatcher("allowPrivateKeyIds", options?.allowPrivateKeyIds),
            isAllowedFileName: createAllowMatcher("allowFileNames", options?.allowFileNames),
        };
        return {
            file(source: SecretLintSourceCode) {
                if (source.ext === ".p12") {
                    return reportIfFoundPrivateKeyP12Format({ source, options: normalizedOptions, context, t });
                } else if (source.ext === ".json") {
                    return reportIfFoundPrivateKeyJSONFormat({ source, options: normalizedOptions, context, t });
                }
            },
        };
    },
};
