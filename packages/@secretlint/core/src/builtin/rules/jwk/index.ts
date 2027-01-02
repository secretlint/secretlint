import type { SecretLintRuleCreator } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";
import { isDummyValue } from "../../../helper/dummy-value.js";

export const messages = {
    JWK_PRIVATE_KEY: {
        en: (props: { KEY: string }) => `found JWK private key: ${props.KEY}`,
        ja: (props: { KEY: string }) => `JWKの秘密鍵: ${props.KEY} がみつかりました`,
    },
};

export type Options = {
    /**
     * Define allow pattern written by RegExp-like strings
     * See https://github.com/textlint/regexp-string-matcher#regexp-like-string
     **/
    allows?: string[];
};

/**
 * A JSON object without a nested object that has "kty" and a private member, in any order of the members.
 *
 * - `\{(?=[^{}]{0,16384}\})`: the object is closed. The next parts never leave it, because they do not match a brace.
 *   Each `{` reads only until the next brace, and the rest does not fail after the private member is found,
 *   so the time is linear in the size of the content.
 * - The quotes can be escaped (a JWK in a string of JSON), single (Python), or missing in the names (JavaScript).
 * - A name is complete: it is between quotes, or it has no quotes (`\k<q1>` is empty then) and comes after a space,
 *   `{`, or `,`. So `d` is not found in the name `https://example.org/d`.
 * - JSON allows line feeds before and after a colon.
 * - base64url of a JWK has no padding, but some tools write it, so `=` is accepted after the value.
 */
const JWK_PRIVATE_KEY_PATTERN =
    /\{(?=[^{}]{0,16384}\})(?=[^{}]*?(?<=(?<q1>["'])|[ \t\r\n{,])kty\\{0,7}\k<q1>[ \t\r\n]{0,64}:[ \t\r\n]{0,64}\\{0,7}["'](?<kty>EC|OKP|RSA|AKP)\\{0,7}["'])[^{}]*?(?<=(?<q2>["'])|[ \t\r\n{,])(?<name>d|priv)\\{0,7}\k<q2>[ \t\r\n]{0,64}:[ \t\r\n]{0,64}\\{0,7}["'](?<secret>[A-Za-z0-9_-]{43,2800})={0,2}\\{0,7}["'][^{}]*\}/g;

/**
 * The length of the private member in base64url without the padding
 */
const isPrivateMember = (kty: string, name: string, length: number): boolean => {
    switch (kty) {
        case "EC":
        case "OKP":
            // EC: the size of the curve. 32 (P-256, secp256k1), 48 (P-384), or 66 (P-521) bytes
            // https://www.rfc-editor.org/rfc/rfc7518.html#section-6.2.2.1
            // OKP: 32 (Ed25519, X25519), 56 (X448), or 57 (Ed448) bytes
            // https://www.rfc-editor.org/rfc/rfc8037.html#section-2
            return name === "d" && [43, 64, 75, 76, 88].includes(length);
        case "RSA":
            // The private exponent is as long as the modulus, or a little shorter: 171 for 1024 bits, 342 for 2048 bits
            // https://www.rfc-editor.org/rfc/rfc7518.html#section-6.3.2.1
            return name === "d" && length >= 160;
        case "AKP":
            // ML-DSA: a seed of 32 bytes
            // https://www.rfc-editor.org/rfc/rfc9964.html#section-4
            return name === "priv" && length === 43;
        default:
            return false;
    }
};

/**
 * The base64 or base64url of a text that has "kty", such as `eyJrdHkiOi...`.
 *
 * - A match starts only at the start of the base64, so the time is linear in the size of the content.
 * - `"kty"` becomes one of three texts, because base64 encodes 3 bytes at a time and the name can start at any of them.
 *   These texts do not include the characters that depend on the bytes before and after the name.
 */
const BASE64_JWK_PATTERN =
    /(?<![A-Za-z0-9+/_-])(?=[A-Za-z0-9+/_-]{0,1048576}?(?:Imt0eS|JrdHki|ia3R5I))[A-Za-z0-9+/_-]{100,1048576}(?![A-Za-z0-9+/_-])/g;

/**
 * Decode base64 or base64url. Each character of the result is a byte, and a JWK has only ASCII characters in the parts
 * that this rule reads.
 */
const decodeBase64 = (text: string): string => {
    // One character left over can not be a byte, and atob() throws an error for it
    const length = text.length % 4 === 1 ? text.length - 1 : text.length;
    return atob(text.slice(0, length).replaceAll("-", "+").replaceAll("_", "/"));
};

/**
 * Return the objects in the text that are a JWK with a private key
 */
const findPrivateKeys = (text: string): string[] => {
    return [...text.matchAll(JWK_PRIVATE_KEY_PATTERN)]
        .filter(({ groups: { kty = "", name = "", secret = "" } = {} }) => {
            return isPrivateMember(kty, name, secret.length) && !isDummyValue(secret);
        })
        .map((match) => match[0]);
};

export const creator: SecretLintRuleCreator<Options> = {
    messages,
    meta: {
        id: "@secretlint/secretlint-rule-jwk",
        recommended: false,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/jwk.md",
        },
    },
    patterns: [
        {
            // The whole object is reported, because an RSA key has other private members (p, q, dp, dq, qi) too
            pattern: JWK_PRIVATE_KEY_PATTERN,
            // `kty":"`, `kty: "`, `kty\":\"`, and a line feed before or after the colon
            keywords: [{ keyword: "kty", after: "[\"' \t\r\n:\\\\]{2,}" }],
            // A JWK often has multiple lines
            scope: "file",
            report(match, context) {
                const { kty = "", name = "", secret = "" } = match.groups ?? {};
                if (!isPrivateMember(kty, name, secret.length)) {
                    return;
                }
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("JWK_PRIVATE_KEY", { KEY: match.text }),
                    range: match.range,
                });
            },
        },
        {
            // A public key has the same form, such as `did:jwk:eyJ...`, so the text is decoded to find the private member
            pattern: BASE64_JWK_PATTERN,
            keywords: ["Imt0eS", "JrdHki", "ia3R5I"],
            scope: "line",
            report(match, context) {
                const allows = context.options.allows ?? [];
                const privateKeys = findPrivateKeys(decodeBase64(match.text));
                // `allows` is compared with the decoded objects too, so that it can have the `kid` of a key for tests
                if (privateKeys.every((privateKey) => matchPatterns(privateKey, allows).length > 0)) {
                    return;
                }
                if (matchPatterns(match.text, allows).length > 0) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("JWK_PRIVATE_KEY", { KEY: match.text }),
                    range: match.range,
                });
            },
        },
    ],
};
