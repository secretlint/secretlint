import { isUtf8 } from "node:buffer";
import type { SecretLintCoreResultMessage } from "@secretlint/types";

const ASTERISK = 0x2a;
/**
 * Return the number of bytes of the valid UTF-8 character at the index, or 0 if no valid character starts there
 */
const validCharacterSize = (bytes: Buffer, index: number): number => {
    const byte = bytes[index] as number;
    if (byte < 0x80) {
        return 1;
    }
    const size = byte >= 0xf0 ? 4 : byte >= 0xe0 ? 3 : 2;
    return index + size <= bytes.length && isUtf8(bytes.subarray(index, index + size)) ? size : 0;
};

/**
 * Mask the ranges of the messages in the bytes of a file that is not valid UTF-8, and keep all other bytes.
 *
 * A range has indexes in the content that was decoded as UTF-8 without the byte order mark,
 * and the decoding replaces invalid bytes, so an index is not a position in the bytes.
 * So the bytes are divided into valid characters and runs of invalid bytes, and the length of each decoded part is added.
 * The bytes of a part are masked if a range has any of it.
 */
export const maskBytes = (
    bytes: Uint8Array,
    messages: readonly Pick<SecretLintCoreResultMessage, "range">[],
): Uint8Array => {
    const source = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const masked = Buffer.from(source);
    if (messages.length === 0) {
        return masked;
    }
    const hasBOM = source[0] === 0xef && source[1] === 0xbb && source[2] === 0xbf;
    let start = hasBOM ? 3 : 0;
    // The index of the start of the part in the decoded content
    let index = 0;
    while (start < source.length) {
        const size = validCharacterSize(source, start);
        let end = start + size;
        let nextIndex = index + (size === 4 ? 2 : 1);
        if (size === 0) {
            end = start + 1;
            while (end < source.length && validCharacterSize(source, end) === 0) {
                end++;
            }
            // How many characters replace the invalid bytes is up to the decoder
            nextIndex = index + source.toString("utf8", start, end).length;
        }
        if (messages.some(({ range }) => range[0] < nextIndex && index < range[1])) {
            masked.fill(ASTERISK, start, end);
        }
        index = nextIndex;
        start = end;
    }
    return masked;
};
