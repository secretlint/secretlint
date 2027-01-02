import type { SecretLintCoreResultMessage } from "@secretlint/types";
import { hasUtf8BOM } from "./keyword-scan.js";

type MaskMessage = Pick<SecretLintCoreResultMessage, "range">;

const ASTERISK = 0x2a;
const BOM = "\ufeff";
// TextDecoder is in browsers and Node.js
const textDecoder = new TextDecoder("utf-8", { ignoreBOM: true });

/**
 * Return the number of bytes of the valid UTF-8 character at the index, or 0 if no valid character starts there
 */
const validCharacterSize = (bytes: Uint8Array, index: number): number => {
    const byte = bytes[index] as number;
    if (byte < 0x80) {
        return 1;
    }
    if (byte < 0xc2 || byte > 0xf4) {
        return 0;
    }
    const size = byte >= 0xf0 ? 4 : byte >= 0xe0 ? 3 : 2;
    if (index + size > bytes.length) {
        return 0;
    }
    // The second byte has a smaller range after these bytes:
    // it excludes characters in more bytes than needed (E0, F0), surrogates (ED), and values over U+10FFFF (F4)
    const second = bytes[index + 1] as number;
    const secondMin = byte === 0xe0 ? 0xa0 : byte === 0xf0 ? 0x90 : 0x80;
    const secondMax = byte === 0xed ? 0x9f : byte === 0xf4 ? 0x8f : 0xbf;
    if (second < secondMin || second > secondMax) {
        return 0;
    }
    for (let i = index + 2; i < index + size; i++) {
        if (((bytes[i] as number) & 0xc0) !== 0x80) {
            return 0;
        }
    }
    return size;
};

/**
 * Return the ranges that are not empty, in the order of their start
 */
const sortRanges = (messages: readonly MaskMessage[]): (readonly [number, number])[] => {
    return messages
        .map(({ range }) => range)
        .filter(([rangeStart, rangeEnd]) => rangeStart < rangeEnd)
        .sort((a, b) => a[0] - b[0]);
};

const maskString = (content: string, messages: readonly MaskMessage[]): string => {
    const contentStart = content.startsWith(BOM) ? BOM.length : 0;
    let output = "";
    // The start of the part that is not in `output` yet
    let copied = 0;
    for (const [rangeStart, rangeEnd] of sortRanges(messages)) {
        const start = Math.max(contentStart + rangeStart, copied);
        const end = Math.min(contentStart + rangeEnd, content.length);
        if (start < end) {
            output += content.slice(copied, start) + "*".repeat(end - start);
            copied = end;
        }
    }
    return output + content.slice(copied);
};

/**
 * A range has indexes in the decoded content, and the decoding replaces invalid bytes,
 * so an index is not a position in the bytes.
 * So the bytes are divided into valid characters and runs of invalid bytes, and the length of each decoded part is added.
 * A part is masked if a range has any of it.
 */
const maskBytes = (source: Uint8Array, messages: readonly MaskMessage[]): Uint8Array => {
    const ranges = sortRanges(messages);
    // A mask is never longer than the bytes that it replaces, because a character is never longer than its bytes.
    // A range can be the whole file, so do not create an object for each character
    const output = new Uint8Array(source.length);
    let outputLength = 0;
    // The start of the bytes that are not in `output` yet
    let copied = 0;
    let start = hasUtf8BOM(source) ? 3 : 0;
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
            length = textDecoder.decode(source.subarray(start, end)).length;
        }
        for (let range = ranges[rangeCursor]; range && range[0] < index + length; range = ranges[++rangeCursor]) {
            maskEnd = Math.max(maskEnd, range[1]);
        }
        if (index < maskEnd) {
            output.set(source.subarray(copied, start), outputLength);
            outputLength += start - copied;
            output.fill(ASTERISK, outputLength, outputLength + length);
            outputLength += length;
            copied = end;
        }
        index += length;
        start = end;
    }
    output.set(source.subarray(copied), outputLength);
    outputLength += source.length - copied;
    return output.subarray(0, outputLength);
};

/**
 * Return true if the bytes start with the byte order mark of UTF-16, in little endian or big endian
 */
const hasUtf16BOM = (bytes: Uint8Array): boolean => {
    return (bytes[0] === 0xff && bytes[1] === 0xfe) || (bytes[0] === 0xfe && bytes[1] === 0xff);
};

/**
 * An index in the decoded content is a UTF-16 code unit, so it is always 2 bytes after the byte order mark.
 * If a range has half of a surrogate pair, the whole pair is masked, as `maskBytes()` masks a whole character
 */
const maskUtf16Bytes = (source: Uint8Array, messages: readonly MaskMessage[]): Uint8Array => {
    // `slice()` of a Buffer does not copy
    const output = new Uint8Array(source);
    const isLittleEndian = source[0] === 0xff;
    const BOM_UNITS = 1;
    const unitLength = Math.floor(source.length / 2);
    // true if the units before and after the boundary are a surrogate pair
    const isInPair = (boundary: number): boolean => {
        if (boundary <= BOM_UNITS || boundary >= unitLength) {
            return false;
        }
        const highByteOffset = isLittleEndian ? 1 : 0;
        const before = source[(boundary - 1) * 2 + highByteOffset] as number;
        const after = source[boundary * 2 + highByteOffset] as number;
        return (before & 0xfc) === 0xd8 && (after & 0xfc) === 0xdc;
    };
    for (const [rangeStart, rangeEnd] of sortRanges(messages)) {
        let start = BOM_UNITS + Math.max(rangeStart, 0);
        let end = Math.min(BOM_UNITS + rangeEnd, unitLength);
        if (start >= end) {
            continue;
        }
        start -= isInPair(start) ? 1 : 0;
        end += isInPair(end) ? 1 : 0;
        for (let unit = start; unit < end; unit++) {
            output[unit * 2] = isLittleEndian ? ASTERISK : 0;
            output[unit * 2 + 1] = isLittleEndian ? 0 : ASTERISK;
        }
    }
    return output;
};

/**
 * Return the content with the ranges of the lint messages replaced by `*`.
 * A string returns a string, and bytes return bytes.
 *
 * `content` must be the same as the linted one, because a range is a position in it.
 * It can start with a byte order mark, which a range does not count.
 * It does not change `content`, and does not read or write a file.
 *
 * Use the bytes for a file that may not be valid UTF-8: all bytes outside the ranges are kept.
 * A string has already lost the invalid bytes.
 * The bytes of a text file in UTF-16 with a byte order mark stay in UTF-16.
 */
export function applyMask(content: string, messages: readonly MaskMessage[]): string;
export function applyMask(content: Uint8Array, messages: readonly MaskMessage[]): Uint8Array;
export function applyMask(content: string | Uint8Array, messages: readonly MaskMessage[]): string | Uint8Array {
    if (typeof content === "string") {
        return maskString(content, messages);
    }
    return hasUtf16BOM(content) ? maskUtf16Bytes(content, messages) : maskBytes(content, messages);
}
