import type { SecretLintRuleCreator, SecretLintRulePattern } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export const messages = {
    GITHUB_TOKEN: {
        en: (props: { KEY: string; typeName: string }) => `found GitHub Token(${props.typeName}): ${props.KEY}`,
        ja: (props: { KEY: string; typeName: string }) =>
            `GitHub Token(${props.typeName})が見つかりました： ${props.KEY}`,
    },
};

export type Options = {
    /**
     * Define allow pattern written by RegReg-like strings
     * See https://github.com/textlint/regexp-string-matcher#regexp-like-string
     **/
    allows?: string[];
    /**
     * Validate the CRC32 checksum of classic 40-character tokens (ghp_, gho_, ghu_, ghs_, ghr_ with a Base62 body).
     * Matches with an invalid checksum are not reported. Enabled by default; set `false` to report them.
     **/
    checkChecksum?: boolean;
};

type GITHUB_TOKEN_TYPE = "ghp" | "gho" | "ghu" | "ghs" | "ghr" | "github_pat";
// ghp for GitHub personal access tokens
// gho for OAuth access tokens
// ghu for GitHub user-to-server tokens
// ghs for GitHub server-to-server tokens
// ghr for refresh tokens
// github_pat for fine-grained personal access tokens
const typeMap = new Map<GITHUB_TOKEN_TYPE, string>([
    ["ghp", "GitHub personal access tokens"],
    ["gho", "OAuth access tokens"],
    ["ghu", "GitHub user-to-server tokens"],
    ["ghs", "GitHub server-to-server tokens"],
    ["ghr", "refresh tokens"],
    ["github_pat", "fine-grained personal access tokens"],
]);

const BASE62_ALPHABET = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
const CLASSIC_TOKEN = /^gh[pousr]_([A-Za-z0-9]{30})([A-Za-z0-9]{6})$/;

/**
 * A classic token has 30 Base62 characters of random data and a six-character Base62 CRC32 checksum of that data.
 * https://github.blog/engineering/platform-security/behind-githubs-new-authentication-token-formats/
 * Tokens that are not in this shape (fine-grained PATs, JWT-style installation tokens, bodies with "_") are not checked.
 */
const validChecksum = (token: string): boolean => {
    const match = CLASSIC_TOKEN.exec(token);
    if (!match) {
        return true;
    }
    const [, entropy, encodedChecksum] = match;
    let crc = 0xffffffff;
    for (let i = 0; i < entropy.length; i++) {
        crc ^= entropy.charCodeAt(i);
        for (let bit = 0; bit < 8; bit++) {
            crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
        }
    }
    let checksum = 0;
    for (let i = 0; i < encodedChecksum.length; i++) {
        checksum = checksum * 62 + BASE62_ALPHABET.indexOf(encodedChecksum[i]);
    }
    return (crc ^ 0xffffffff) >>> 0 === checksum;
};

const reportGitHubToken: SecretLintRulePattern<Options>["report"] = (match, context) => {
    const type = match.groups?.type as GITHUB_TOKEN_TYPE;
    const typeName = typeMap.get(type);
    if (!typeName) {
        throw new Error("Unknown type:" + typeName);
    }
    if (context.options.checkChecksum !== false && !validChecksum(match.text)) {
        return;
    }
    const allowedResults = matchPatterns(match.text, context.options.allows ?? []);
    if (allowedResults.length > 0) {
        return;
    }
    const t = context.createTranslator(messages);
    context.report({
        message: t("GITHUB_TOKEN", {
            KEY: match.text,
            typeName,
        }),
        range: match.range,
    });
};

export const creator: SecretLintRuleCreator<Options> = {
    messages,
    meta: {
        id: "@secretlint/secretlint-rule-github",
        recommended: true,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/github.md",
        },
    },
    patterns: [
        {
            // token length should be 40
            // https://github.blog/2021-04-05-behind-githubs-new-authentication-token-formats/
            pattern: /(?<!\p{L})(?<type>ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9_]{36}(?![A-Za-z0-9_])/gu,
            keywords: ["ghp_", "gho_", "ghu_", "ghs_", "ghr_"],
            scope: "line",
            report: reportGitHubToken,
        },
        {
            // fine-grained personal access tokens. FIXME: Format of the token is unclear
            // https://github.com/community/community/discussions/36441#discussioncomment-4014190
            pattern: /(?<!\p{L})(?<type>github_pat)_[A-Za-z0-9_]{82}(?![A-Za-z0-9_])/gu,
            keywords: ["github_pat_"],
            scope: "line",
            report: reportGitHubToken,
        },
        {
            // new format: ghs_<AppID>_<JWT> (~520 chars, JWT contains three base64url segments separated by dots)
            // https://github.blog/changelog/2026-04-24-notice-about-upcoming-new-format-for-github-app-installation-tokens/
            pattern:
                /(?<!\p{L})(?<type>ghs)_[0-9]{1,20}_[A-Za-z0-9_-]{1,1000}\.[A-Za-z0-9_-]{1,10000}\.[A-Za-z0-9_-]{1,1000}(?![A-Za-z0-9_-])/gu,
            keywords: ["ghs_"],
            scope: "line",
            report: reportGitHubToken,
        },
    ],
};
