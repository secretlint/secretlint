import type { SecretLintRuleCreator } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export const messages = {
    PrivateKey: {
        en: (props: { KEY: string }) => `found private key: ${props.KEY}`,
        ja: (props: { KEY: string }) => `秘密鍵: ${props.KEY} がみつかりました`,
    },
};

export type Options = {
    /**
     * Define allow pattern written by RegReg-like strings
     * See https://github.com/textlint/regexp-string-matcher#regexp-like-string
     **/
    allows?: string[];
};

/**
 * Regular expression to detect private keys and extract Base64 content in one pass
 * Based on https://docs.cribl.io/docs/regexesyml
 * Captures the Base64 content (group 1) between BEGIN and END markers
 *
 * Length constraint {50,10000} (heuristic):
 * - Minimum 50: Excludes short placeholders. An Ed25519 key has 64 chars, and a P-256 key without
 *   the curve and the public key (RFC 5915) has 52 chars. validateBase64KeyContent() checks the rest
 * - Maximum 10000: Heuristically prevents catastrophic backtracking and extremely large inputs
 *
 * Character class [A-Za-z0-9+/=\s\\]:
 * - Restricts to Base64 characters, whitespace, and backslash to prevent ReDoS attacks
 * - Backslash included to handle JSON escape sequences (\n, \r, \t)
 * - Fails fast on invalid characters, reducing backtracking complexity
 *
 * ReDoS mitigation:
 * - Uses greedy quantifier (no ?) to reduce backtracking ambiguity
 * - Simplified optional parts to minimize exponential complexity
 * - Length limit ensures bounded execution time
 */
const PEM_CONTENT_PATTERN =
    /-----BEGIN[ ]?(?:(?:RSA|DSA|EC|OPENSSH) )?PRIVATE KEY-----\n?([A-Za-z0-9+/=\s\\]{50,10000})\n?-----END[ ]?(?:(?:RSA|DSA|EC|OPENSSH) )?PRIVATE KEY-----/gm;

/**
 * Regular expression to detect the private key block of OpenPGP (RFC 9580, 6.2)
 * Captures the Base64 content (group 1) after the armor headers such as "Version: GnuPG v2"
 *
 * - Maximum 100000: a key with subkeys, user IDs, and signatures is longer than the other private keys
 *
 * ReDoS mitigation:
 * - An armor header starts with a line break, and its value has no line break and no backslash but an escaped quote,
 *   so there is only one way to match the headers
 * - The content has no "-", so it stops at the next marker
 */
const PGP_CONTENT_PATTERN =
    /-----BEGIN PGP PRIVATE KEY BLOCK-----(?:(?:\r?\n|(?:\\{1,4}r)?\\{1,4}n)(?:\\\r?\n)?[ \t]{0,100}[A-Za-z]{1,30}: (?:[^\r\n\\]|\\{1,4}[\"']){0,300}){0,10}([A-Za-z0-9+/=\s\\]{50,100000})-----END PGP PRIVATE KEY BLOCK-----/g;

/**
 * Remove the line breaks and the escape characters of a string literal from the content.
 *
 * - "\n" and "\r\n": a key in JSON or a string literal
 * - "\\n": a key in a string that is escaped twice, such as JSON in JSON
 * - "\/": "/" in JSON written by some serializers, such as json_encode() of PHP
 * - "\" at the end of a line: a string literal of multiple lines
 */
function removeEscapes(content: string): string {
    return content.replace(/\s|\\+[nr]|\\/g, "");
}

/**
 * Check if the Base64 content is an OpenPGP secret key.
 * The first packet of a private key block is a Secret-Key packet (type 5): 0x94 to 0x96 in the legacy format, or 0xC5.
 * A key that is protected by a passphrase is a Secret-Key packet too.
 *
 * - RFC 9580: OpenPGP, 4.2 (packet headers) and 5.5 (key material packets)
 *   https://datatracker.ietf.org/doc/html/rfc9580
 */
function isPgpSecretKey(base64Content: string): boolean {
    // 12 chars of Base64 without padding = 9 bytes: the type (1), the length (1 to 5), and the version (1)
    const headerBase64 = /^[A-Za-z0-9+/]{12}/.exec(base64Content)?.[0];
    if (headerBase64 === undefined) {
        return false;
    }
    const header = new DataView(Uint8Array.from(atob(headerBase64), (c) => c.charCodeAt(0)).buffer);
    const type = header.getUint8(0);
    const first = header.getUint8(1);
    let length: number;
    let lengthBytes: number;
    if (type === 0x94 || (type === 0xc5 && first < 192)) {
        [length, lengthBytes] = [first, 1];
    } else if (type === 0x95) {
        [length, lengthBytes] = [header.getUint16(1), 2];
    } else if (type === 0x96) {
        [length, lengthBytes] = [header.getUint32(1), 4];
    } else if (type === 0xc5 && first < 224) {
        [length, lengthBytes] = [(first - 192) * 256 + header.getUint8(2) + 192, 2];
    } else if (type === 0xc5 && first === 255) {
        [length, lengthBytes] = [header.getUint32(2), 5];
    } else {
        return false;
    }
    const version = header.getUint8(1 + lengthBytes);
    if (version < 3 || version > 6) {
        return false;
    }
    // The content also has the other packets and the optional checksum ("=" and 4 chars), so it is longer than the packet
    const contentBytes = Math.floor((base64Content.replace(/=.*$/, "").length * 3) / 4);
    return contentBytes >= 1 + lengthBytes + length;
}

/**
 * Check if the Base64 content is a whole DER private key of less than 130 bytes.
 * The keys of Ed25519, Ed448, X25519, X448, small EC curves such as P-256, and ML-DSA with only the seed are so short.
 *
 * The first bytes are:
 * - 0x30 <length>: SEQUENCE. The length is one byte below 0x80, so the Base64 does not start with "MI"
 * - 0x02 0x01 <version>: INTEGER
 * - 0x30 (AlgorithmIdentifier of PKCS#8) or 0x04 (OCTET STRING of an EC private key)
 *
 * These bytes are few, so the length must also be equal to the length of the content.
 * It rejects a placeholder that only starts like a key.
 */
function isShortDerPrivateKey(base64Content: string): boolean {
    // 8 chars of Base64 without padding = 6 bytes. atob() throws if a placeholder has fewer chars
    const headerBase64 = /^[A-Za-z0-9+/]{8}/.exec(base64Content)?.[0];
    if (headerBase64 === undefined) {
        return false;
    }
    const header = atob(headerBase64);
    const [sequence, length, integer, integerLength, version, next] = Array.from(header, (c) => c.charCodeAt(0));
    if (sequence !== 0x30 || length >= 0x80 || integer !== 0x02 || integerLength !== 0x01) {
        return false;
    }
    // PKCS#8: version is 0 (RFC 5208) or 1 (RFC 5958). EC private key: version is 1 (RFC 5915)
    const isPkcs8 = (version === 0 || version === 1) && next === 0x30;
    const isEcPrivateKey = version === 1 && next === 0x04;
    if (!isPkcs8 && !isEcPrivateKey) {
        return false;
    }
    const contentBytes = Math.floor((base64Content.replace(/=+$/, "").length * 3) / 4);
    return contentBytes === length + 2;
}

/**
 * Validate if the Base64 content is a real private key or a placeholder
 * Based on Base64 validation approach without decoding
 *
 * References:
 * - RFC 7468: Textual Encodings of PKIX, PKCS, and CMS Structures
 *   https://tools.ietf.org/html/rfc7468
 * - RFC 4648: The Base16, Base32, and Base64 Data Encodings
 *   https://datatracker.ietf.org/doc/html/rfc4648
 * - RFC 5208: PKCS #8: Private-Key Information Syntax v1.2
 *   https://datatracker.ietf.org/doc/html/rfc5208
 * - RFC 5958: Asymmetric Key Packages
 *   https://datatracker.ietf.org/doc/html/rfc5958
 * - RFC 5915: Elliptic Curve Private Key Structure
 *   https://datatracker.ietf.org/doc/html/rfc5915
 * - RFC 8410: Algorithm Identifiers for Ed25519, Ed448, X25519, and X448
 *   https://datatracker.ietf.org/doc/html/rfc8410
 * - RFC 3447: PKCS #1: RSA Cryptography Specifications v2.1
 *   https://datatracker.ietf.org/doc/html/rfc3447
 * - OpenSSH PROTOCOL.key
 *   https://github.com/openssh/openssh-portable/blob/81a6355b175fc90f51e164728a111d925d8575c8/PROTOCOL.key
 *
 * @param base64Content - The Base64-encoded key content (without PEM headers)
 * @returns true if it's likely a real private key, false if it's a placeholder
 */
function validateBase64KeyContent(base64Content: string): boolean {
    // 1. Base64 format validation (RFC 4648)
    // Reject non-Base64 characters like "...", "***", "xxx"
    if (!/^[A-Za-z0-9+/]+=*$/.test(base64Content)) {
        return false;
    }

    // 2. Short keys: Ed25519 = 64 chars, EC P-256 ("BEGIN EC PRIVATE KEY") = 164 chars
    if (isShortDerPrivateKey(base64Content)) {
        return true;
    }

    // 3. Minimum length check (Base64 100 chars = ~75 bytes decoded)
    // The other keys are longer: EC P-256 in PKCS#8 = 184 chars, RSA-1024 ≈ 800 chars
    if (base64Content.length < 100) {
        return false;
    }

    // 4. Magic byte check (in Base64)
    // ASN.1 format (PKCS#1, PKCS#8, SEC1) of 130 bytes or more: 0x30 0x81 or 0x30 0x82 (SEQUENCE) → "MI*"
    // OpenSSH format: "openssh-key-v1\0" → "b3BlbnNzaC1rZXktdjE"
    const validMagicBytes = /^(MI|b3BlbnNzaC1rZXktdjE)/;

    if (!validMagicBytes.test(base64Content)) {
        return false;
    }

    return true;
}

export const creator: SecretLintRuleCreator<Options> = {
    messages,
    meta: {
        id: "@secretlint/secretlint-rule-privatekey",
        recommended: true,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/privatekey.md",
        },
    },
    patterns: [
        {
            // A private key has multiple lines, so the scope is "file"
            pattern: PEM_CONTENT_PATTERN,
            keywords: ["PRIVATE KEY"],
            scope: "file",
            report(match, context) {
                const base64Raw = match.captures[1] || "";
                const allowedResults = matchPatterns(match.text, context.options.allows ?? []);
                if (allowedResults.length > 0) {
                    return;
                }
                const base64Content = removeEscapes(base64Raw);
                // Validate if it's a real private key or a placeholder
                if (!validateBase64KeyContent(base64Content)) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("PrivateKey", {
                        KEY: match.text,
                    }),
                    range: match.range,
                });
            },
        },
        {
            // A private key has multiple lines, so the scope is "file"
            pattern: PGP_CONTENT_PATTERN,
            keywords: ["PGP PRIVATE KEY BLOCK"],
            scope: "file",
            report(match, context) {
                if (matchPatterns(match.text, context.options.allows ?? []).length > 0) {
                    return;
                }
                if (!isPgpSecretKey(removeEscapes(match.captures[1] || ""))) {
                    return;
                }
                const t = context.createTranslator(messages);
                context.report({
                    message: t("PrivateKey", {
                        KEY: match.text,
                    }),
                    range: match.range,
                });
            },
        },
    ],
};
