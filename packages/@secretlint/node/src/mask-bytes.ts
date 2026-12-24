import type { SecretLintCoreResultMessage } from "@secretlint/types";

const ASTERISK = 0x2a;
const isAscii = (byte: number): boolean => byte < 0x80;

/**
 * Mask the ranges of the messages in the bytes of a file that is not valid UTF-8, and keep all other bytes.
 *
 * A range has indexes in the content that was decoded as UTF-8 without the byte order mark,
 * and the decoding replaces invalid bytes, so an index is not a position in the bytes.
 * An ASCII byte is always decoded to one character, and it never joins the bytes around it.
 * So the bytes are divided into runs of ASCII bytes and runs of other bytes, and each run is decoded alone.
 * If a range has a part of a run of other bytes, the whole run is masked.
 */
export const maskBytes = (
    bytes: Uint8Array,
    messages: readonly Pick<SecretLintCoreResultMessage, "range">[],
): Uint8Array => {
    const source = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const masked = Buffer.from(source);
    const hasBOM = source[0] === 0xef && source[1] === 0xbb && source[2] === 0xbf;
    let runStart = hasBOM ? 3 : 0;
    // The index of the start of the run in the decoded content
    let index = 0;
    while (runStart < source.length) {
        const ascii = isAscii(source[runStart] as number);
        let runEnd = runStart + 1;
        while (runEnd < source.length && isAscii(source[runEnd] as number) === ascii) {
            runEnd++;
        }
        const nextIndex = index + (ascii ? runEnd - runStart : source.toString("utf8", runStart, runEnd).length);
        for (const { range } of messages) {
            const start = Math.max(range[0], index);
            const end = Math.min(range[1], nextIndex);
            if (start >= end) {
                continue;
            }
            if (ascii) {
                masked.fill(ASTERISK, runStart + start - index, runStart + end - index);
            } else {
                masked.fill(ASTERISK, runStart, runEnd);
            }
        }
        index = nextIndex;
        runStart = runEnd;
    }
    return masked;
};
