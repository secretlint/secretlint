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
 * Return the bytes of a text file with the ranges of the lint messages replaced by `*`.
 *
 * `bytes` must be the same content as the linted one, because a range is a position in it.
 * It only returns new bytes: it does not change `bytes`, and does not read or write a file.
 * All bytes outside the ranges are kept, also in a file that is not valid UTF-8.
 *
 * A range has indexes in the content that was decoded as UTF-8 without the byte order mark,
 * and the decoding replaces invalid bytes, so an index is not a position in the bytes.
 * So the bytes are divided into valid characters and runs of invalid bytes, and the length of each decoded part is added.
 * A part is masked if a range has any of it.
 */
export const applyMask = (
    bytes: Uint8Array,
    messages: readonly Pick<SecretLintCoreResultMessage, "range">[],
): Uint8Array => {
    const source = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const ranges = messages
        .map(({ range }) => range)
        .filter(([rangeStart, rangeEnd]) => rangeStart < rangeEnd)
        .sort((a, b) => a[0] - b[0]);
    // A mask is never longer than the bytes that it replaces, because a character is never longer than its bytes.
    // A range can be the whole file, so do not create an object for each character
    const output = Buffer.allocUnsafe(source.length);
    let outputLength = 0;
    // The start of the bytes that are not in `output` yet
    let copied = 0;
    const hasBOM = source[0] === 0xef && source[1] === 0xbb && source[2] === 0xbf;
    let start = hasBOM ? 3 : 0;
    // The index of the start of the part in the decoded content
    let index = 0;
    let rangeCursor = 0;
    // The largest end of the ranges that start before the end of the part
    let maskEnd = 0;
    while (start < source.length && (rangeCursor < ranges.length || index < maskEnd)) {
        const size = validCharacterSize(source, start);
        let end = start + size;
        let length = size === 4 ? 2 : 1;
        if (size === 0) {
            end = start + 1;
            while (end < source.length && validCharacterSize(source, end) === 0) {
                end++;
            }
            // How many characters replace the invalid bytes is up to the decoder
            length = source.toString("utf8", start, end).length;
        }
        for (let range = ranges[rangeCursor]; range && range[0] < index + length; range = ranges[++rangeCursor]) {
            maskEnd = Math.max(maskEnd, range[1]);
        }
        if (index < maskEnd) {
            outputLength += source.copy(output, outputLength, copied, start);
            output.fill(ASTERISK, outputLength, outputLength + length);
            outputLength += length;
            copied = end;
        }
        index += length;
        start = end;
    }
    outputLength += source.copy(output, outputLength, copied);
    return output.subarray(0, outputLength);
};
