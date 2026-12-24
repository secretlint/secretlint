import path from "node:path";

/**
 * File names that are not valid UTF-8.
 *
 * On Linux a file name is a list of bytes, such as `caf\xE9.txt` in Latin-1. Node.js gives it as a string in which
 * U+FFFD replaces the bytes that are not valid UTF-8, and the string does not open the file.
 * The walker keeps such a byte in the string instead: the bytes 0x80-0xFF are the lone surrogates U+DC80-U+DCFF,
 * as `surrogateescape` of Python does (https://peps.python.org/pep-0383/).
 * Text that is valid UTF-8 never decodes to a lone surrogate, so the bytes can be read from the string again.
 */
const ESCAPED_BYTE_START = 0xdc00;
const LONE_SURROGATE = /\p{Surrogate}/gu;
/**
 * A name on Linux and macOS can have the characters `\xE9` themselves. On Windows `\` is a separator.
 */
const LITERAL_ESCAPE = /\\(?=x[0-9A-F]{2})/g;
const isEscapedByte = (code: number): boolean => code >= 0xdc80 && code <= 0xdcff;

/** The length of the UTF-8 character that starts with `byte`, or 1 for a byte that starts no character */
const characterLength = (byte: number): number => {
    if (byte >= 0xc2 && byte <= 0xdf) return 2;
    if (byte >= 0xe0 && byte <= 0xef) return 3;
    if (byte >= 0xf0 && byte <= 0xf4) return 4;
    return 1;
};

const isReplacementCharacter = (bytes: Buffer): boolean =>
    bytes.length === 3 && bytes[0] === 0xef && bytes[1] === 0xbf && bytes[2] === 0xbd;

/**
 * Decode `bytes` as UTF-8. Each byte that is not valid UTF-8 is a lone surrogate, so no byte is lost.
 */
export const decodeBytes = (bytes: Buffer): string => {
    const text = bytes.toString();
    if (!text.includes("\uFFFD")) return text;
    const parts: string[] = [];
    let index = 0;
    while (index < bytes.length) {
        const character = bytes.subarray(index, index + characterLength(bytes[index] as number));
        const decoded = character.toString();
        if (decoded.includes("\uFFFD") && !isReplacementCharacter(character)) {
            parts.push(String.fromCharCode(ESCAPED_BYTE_START + (bytes[index] as number)));
            index++;
        } else {
            parts.push(decoded);
            index += character.length;
        }
    }
    return parts.join("");
};

/**
 * Convert a path that the walker returned to the value that the functions of `node:fs` accept.
 * It is the same string, except for a path that is not valid UTF-8, which is a Buffer of its bytes.
 */
export const toFileSystemPath = (filePath: string): string | Buffer => {
    if (filePath.isWellFormed()) return filePath;
    const parts: Buffer[] = [];
    for (const character of filePath) {
        const code = character.charCodeAt(0);
        parts.push(
            character.length === 1 && isEscapedByte(code)
                ? Buffer.from([code - ESCAPED_BYTE_START])
                : Buffer.from(character),
        );
    }
    return Buffer.concat(parts);
};

/**
 * Convert a path that the walker returned to text for people and for other programs.
 * A byte that is not valid UTF-8 is written as `\xE9`.
 * If a name has the characters `\xE9` themselves, the backslash is written as `\x5C`, so two paths never have the same text.
 */
export const toDisplayPath = (filePath: string): string => {
    const text = path.sep === "/" ? filePath.replace(LITERAL_ESCAPE, "\\x5C") : filePath;
    if (text.isWellFormed()) return text;
    return text.replace(LONE_SURROGATE, (character) => {
        const code = character.charCodeAt(0);
        return isEscapedByte(code)
            ? `\\x${(code - ESCAPED_BYTE_START).toString(16).toUpperCase()}`
            : character.toWellFormed();
    });
};
