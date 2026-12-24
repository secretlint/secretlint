import type { SecretLintRuleCreator, SecretLintRulePattern } from "@secretlint/types";
import { matchPatterns } from "@textlint/regexp-string-matcher";

export const messages = {
    MongoDBConnection: {
        en: (props: { URI: string }) => `found MongoDB connection string: ${props.URI}`,
        ja: (props: { URI: string }) => `MongoDB接続文字列: ${props.URI} がみつかりました`,
    },
    MySQLConnection: {
        en: (props: { URI: string }) => `found MySQL connection string: ${props.URI}`,
        ja: (props: { URI: string }) => `MySQL接続文字列: ${props.URI} がみつかりました`,
    },
    PostgreSQLConnection: {
        en: (props: { URI: string }) => `found PostgreSQL connection string: ${props.URI}`,
        ja: (props: { URI: string }) => `PostgreSQL接続文字列: ${props.URI} がみつかりました`,
    },
};

export type Options = {
    /**
     * Define allow pattern written by RegReg-like strings
     * See https://github.com/textlint/regexp-string-matcher#regexp-like-string
     **/
    allows?: string[];
};

// Common placeholder patterns that should be ignored to avoid false positives
const BUILTIN_IGNORED_PATTERNS = [
    "password",
    "username",
    "secret",
    "mypassword",
    "myusername",
    "root",
    "admin",
    "user",
    "pass",
    "{password}",
    "${password}",
    "{{password}}",
    "{username}",
    "${username}",
    "{{username}}",
    "YOUR_PASSWORD",
    "YOUR_USERNAME",
    "REPLACE_WITH_PASSWORD",
];

/**
 * Check if the string contains variable-like patterns that indicate it's likely a template
 */
function isVariableLikeString(str: string): boolean {
    // Check for common variable patterns with length limits to prevent ReDoS
    const variablePatterns = [
        /\$\{[^}]{1,50}\}/, // ${var}
        /\{\{[^}]{1,50}\}\}/, // {{var}}
        /\{[^}]{1,50}\}/, // {var}
        /%[A-Z_]{1,30}%/, // %VAR%
        /\$[A-Z_]{1,30}/, // $VAR
        /\$\([^)]{1,50}\)/, // $(var)
        /^\$[a-z_][a-z0-9_]{0,30}$/i, // $var
    ];

    return variablePatterns.some((pattern) => pattern.test(str));
}

/**
 * A placeholder in brackets or in bold of Markdown, such as "[YOUR-PASSWORD]", "<password>", and "**password**"
 */
const BRACKET_PLACEHOLDER_PATTERN = /^(?:\[[^\]]{1,100}\]|<[^>]{1,100}>|\*\*[^*]{1,100}\*\*)$/;
/**
 * A masked value, such as "***"
 */
const MASKED_PATTERN = /^[*•.]{3,}$/;
/**
 * A value that has only the words of a placeholder, such as "your_password", "db_password" and "changeme"
 * No word is a series of other words, so that there is one way to match and no ReDoS.
 */
const PLACEHOLDER_WORDS_PATTERN =
    /^(?:(?:your|my|the|some|new|db|database|test|dev|local|user|app|root|admin|postgres|mysql|mongo|example|sample|dummy|strong|secure|super|change|me|replace|with|insert|enter|here|password|passwd|pass|pwd|secret|placeholder)[-_]?)+$/i;
/**
 * A placeholder has at least one of these words. "postgres" and "test" alone can be a real weak password.
 */
const PLACEHOLDER_MAIN_WORD_PATTERN = /pass|pwd|secret|placeholder|your|changeme|change[-_]me/i;

/**
 * Check if the password is a placeholder in a document or an example
 */
function isPlaceholder(password: string): boolean {
    return (
        BRACKET_PLACEHOLDER_PATTERN.test(password) ||
        MASKED_PATTERN.test(password) ||
        (PLACEHOLDER_MAIN_WORD_PATTERN.test(password) && PLACEHOLDER_WORDS_PATTERN.test(password))
    );
}

const LOOPBACK_HOST_PATTERN = /^(?:localhost|127(?:\.\d{1,3}){3}|0\.0\.0\.0|\[::1\]|host\.docker\.internal)$/i;
/**
 * A host name without a dot, such as "db" of Docker Compose. It is resolved only in the local network.
 */
const SINGLE_LABEL_HOST_PATTERN = /^[a-z0-9_-]+$/i;
/**
 * A domain that is reserved for documents and tests, such as "db.example.com" and "mysql.test". No real database has it.
 * https://www.rfc-editor.org/rfc/rfc2606
 */
const RESERVED_DOMAIN_PATTERN = /\.(?:test|example|invalid|localhost)\.?$|(?:^|\.)example\.(?:com|net|org)\.?$/i;

/**
 * The limit of the `host` group in the patterns. A longer list of hosts is cut there.
 */
const MAX_HOST_LENGTH = 100;
/**
 * A list of hosts in brackets of MySQL Connector/J: "[localhost:3306,db:3306]". It is not an IPv6 address.
 */
const BRACKET_HOST_LIST_PATTERN = /^\[([^[\]]*[g-z,][^[\]]*)\]/i;
/**
 * libpq connects to the host of these options instead of the host before the path,
 * such as "@localhost/db?host=/cloudsql/project:region:instance"
 * https://www.postgresql.org/docs/current/libpq-connect.html#LIBPQ-CONNSTRING-URIS
 */
const HOST_OPTION_PATTERN = /(?:^|[&;])host(?:addr)?=/i;
/**
 * The `options` group goes on to the next whitespace, so it can have the text after the closing quote of the URL,
 * such as the next field of a compact JSON. A quote in a value, such as "O'Reilly", does not close the URL.
 */
const CLOSING_QUOTE_PATTERN = /["'`](?=[,;:)\]}>\\]|$)/;

/**
 * The host before the port. A variable can have ":" in it, such as "${HOST:-db}:5432".
 */
const HOST_WITHOUT_PORT_PATTERN = /^(?:\{\{[^}]*\}\}|\$?\{[^}]*\}|\$\([^)]*\)|\$(?![{(])|[^:{$])+/;

/**
 * Check if all hosts of the connection string are only for the local machine, the local network of containers,
 * an example, or a variable.
 * The match can have a character after the host, such as the closing quote of a string,
 * and the rest of a password with "@" before the host.
 */
function isLocalOrPlaceholderHost(hosts: string, options: string): boolean {
    // The rest of the hosts is unknown
    if (hosts.length >= MAX_HOST_LENGTH) return false;
    const ownOptions = options.split(CLOSING_QUOTE_PATTERN, 1)[0] ?? "";
    if (HOST_OPTION_PATTERN.test(ownOptions)) return false;
    // The match can go on after the closing quote of the URL, such as `db",` in a list of strings
    const ownHosts = hosts.split(CLOSING_QUOTE_PATTERN, 1)[0] ?? "";
    const hostList = ownHosts.slice(ownHosts.lastIndexOf("@") + 1);
    return (BRACKET_HOST_LIST_PATTERN.exec(hostList)?.[1] ?? hostList).split(",").every((host) => {
        const name = /^(?:\[[0-9a-f:.]+\]|[^:"'`,;)\]}<>\\]+)/i.exec(host)?.[0] ?? "";
        return (
            LOOPBACK_HOST_PATTERN.test(name) ||
            SINGLE_LABEL_HOST_PATTERN.test(name) ||
            RESERVED_DOMAIN_PATTERN.test(name) ||
            isVariableLikeString(HOST_WITHOUT_PORT_PATTERN.exec(host)?.[0] ?? "")
        );
    });
}

/**
 * Check if the username and password look like real credentials
 */
function isLikelyRealCredential(username: string, password: string): boolean {
    // Skip example credentials that repeat the username as the password
    if (username === password) return false;

    // Skip if it's too short or too simple
    if (password.length < 4) return false;

    // Skip if it contains variable patterns
    if (isVariableLikeString(password)) return false;

    // Skip if it's exactly a common placeholder (not just contains it)
    const passwordLower = password.toLowerCase();
    if (BUILTIN_IGNORED_PATTERNS.some((pattern) => passwordLower === pattern.toLowerCase())) {
        return false;
    }

    // Skip a regular expression in source code that parses a connection string, such as "([^:]+):([^@]+)@"
    if (username.includes("[^") || password.includes("[^")) return false;

    // Skip if it is a placeholder in a document or an example
    if (isPlaceholder(password)) return false;

    // Skip passwords that are too repetitive (same character repeated)
    if (/^(.)\1{3,}$/.test(password)) return false; // e.g., "aaaa", "1111", "xxxx"

    return true;
}

const createReport = (messageId: keyof typeof messages): SecretLintRulePattern<Options>["report"] => {
    return (match, context) => {
        const username = match.groups?.username;
        const password = match.groups?.password;
        const host = match.groups?.host;

        // Skip if no credentials found
        if (!username || !password) return;

        // Skip if the credentials look like an example
        if (!isLikelyRealCredential(username, password)) return;

        // Skip a database that is only for the local machine or the containers, or whose host is an example or a variable
        if (host && isLocalOrPlaceholderHost(host, match.groups?.options ?? "")) return;

        const allowedResults = matchPatterns(match.text, context.options.allows ?? []);
        if (allowedResults.length > 0) {
            return;
        }
        const t = context.createTranslator(messages);
        context.report({
            message: t(messageId, {
                URI: match.text,
            }),
            range: match.range,
        });
    };
};

export const creator: SecretLintRuleCreator<Options> = {
    messages,
    meta: {
        id: "@secretlint/secretlint-rule-database-connection-string",
        recommended: true,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/database-connection-string.md",
        },
    },
    patterns: [
        {
            // MongoDB URI patterns: mongodb:// and mongodb+srv://
            // Captures: mongodb://[username:password@]host[:port][/database][?options]
            // Using possessive quantifiers to prevent ReDoS
            pattern:
                /mongodb(?:\+srv)?:\/\/(?:(?<username>[^:\/\s]{1,100}):(?<password>[^@\/\s]{1,200})@)?(?<host>[^\/\s?]{1,100})(?:\/(?<database>[^?\s]{0,100}))?(?:\?(?<options>[^\s]{0,500}))?/gi,
            keywords: ["mongodb://", "mongodb+srv://"],
            scope: "line",
            report: createReport("MongoDBConnection"),
        },
        {
            // MySQL URI patterns: jdbc:mysql://, mysql://, mysqlx://
            // Using possessive quantifiers to prevent ReDoS
            pattern:
                /(?:jdbc:)?mysql(?:x)?:\/\/(?:(?<username>[^:\/\s]{1,100}):(?<password>[^@\/\s]{1,200})@)?(?<host>[^\/\s?]{1,100})(?:\/(?<database>[^?\s]{0,100}))?(?:\?(?<options>[^\s]{0,500}))?/gi,
            keywords: ["mysql://", "mysqlx://"],
            scope: "line",
            report: createReport("MySQLConnection"),
        },
        {
            // PostgreSQL URI patterns: postgresql://, postgres://
            // Using possessive quantifiers to prevent ReDoS
            pattern:
                /postgres(?:ql)?:\/\/(?:(?<username>[^:\/\s]{1,100}):(?<password>[^@\/\s]{1,200})@)?(?<host>[^\/\s?]{1,100})(?:\/(?<database>[^?\s]{0,100}))?(?:\?(?<options>[^\s]{0,500}))?/gi,
            keywords: ["postgres://", "postgresql://"],
            scope: "line",
            report: createReport("PostgreSQLConnection"),
        },
    ],
};
