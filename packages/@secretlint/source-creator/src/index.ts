import { isUtf8 } from "node:buffer";
import fs from "node:fs";
import path from "node:path";
import type { SecretLintRawSource } from "@secretlint/types";

/**
 * The number of bytes at the start of a file that decide its content type. It is the same number as Git has
 */
const CONTENT_TYPE_CHECK_SIZE = 8000;
/**
 * The control characters that do not appear in text: 0x01-0x06, 0x10-0x19, 0x1C-0x1F
 * They are the bytes that both the `file` command and the MIME Sniffing Standard treat as not text, except NUL.
 * A byte on which they differ, such as BEL or DEL, does not make a file binary.
 *
 * - https://github.com/file/file/blob/master/src/encoding.c (`text_chars`)
 * - https://mimesniff.spec.whatwg.org/#binary-data-byte
 */
const isBinaryControlCharacter = (byte: number): boolean => {
    return (byte >= 0x01 && byte <= 0x06) || (byte >= 0x10 && byte <= 0x19) || (byte >= 0x1c && byte <= 0x1f);
};
/**
 * The number of UTF-16 code units that are converted at once
 */
const UTF16_CONVERT_UNITS = 64 * 1024;
/**
 * Return the encoding that the byte order mark at the start of the bytes tells, if it is UTF-16
 */
const detectUtf16 = (content: Buffer): "utf-16le" | "utf-16be" | undefined => {
    if (content[0] === 0xff && content[1] === 0xfe) {
        return "utf-16le";
    }
    if (content[0] === 0xfe && content[1] === 0xff) {
        return "utf-16be";
    }
    return undefined;
};
/**
 * true if the bytes start with the byte order mark of UTF-16. The bytes can be the first part of a file
 */
export const isUtf16 = (content: Buffer): boolean => detectUtf16(content) !== undefined;
/**
 * true if the start of a file is valid UTF-8. A character that the end of the checked bytes divides is valid
 */
const isStartOfUtf8 = (content: Buffer): boolean => {
    const head = content.subarray(0, CONTENT_TYPE_CHECK_SIZE);
    // A character is 4 bytes or less, so at most 3 bytes of a divided character are at the end
    const maxDividedBytes = content.length > head.length ? 3 : 0;
    for (let dividedBytes = 0; dividedBytes <= maxDividedBytes; dividedBytes++) {
        if (isUtf8(head.subarray(0, head.length - dividedBytes))) {
            return true;
        }
    }
    return false;
};
/**
 * Detect the content type of a file from the bytes near its start:
 * a file is binary only if it has a NUL byte, is not valid UTF-8, and has another control character that text does
 * not have. Any other file is text.
 *
 * In doubt, a file is text. A secret in a file that is wrongly binary is missed without a message, and a user can not
 * change the content type. A binary file that is read as text only costs a little time.
 *
 * A NUL byte alone does not make a file binary, because text can have it. For example, MySQL writes a NUL byte at the
 * end of the private keys that it generates, and source code can have a NUL byte in a string.
 *
 * A file that starts with the byte order mark of UTF-16 is checked in another way. Half of the bytes of its
 * ASCII characters are 0, so a NUL character is 2 bytes there. UTF-32LE starts with the same 2 bytes, and it is binary,
 * because its next 2 bytes are a NUL character.
 *
 * The file name is not used, because an extension does not tell whether the content can be read as text.
 * Text without a NUL byte does not have to be valid UTF-8: a source file in another encoding can still have a secret
 * in ASCII.
 */
export const detectContentType = (_filePath: string, content: Buffer): SecretLintRawSource["contentType"] => {
    const head = content.subarray(0, CONTENT_TYPE_CHECK_SIZE);
    if (!isUtf16(head)) {
        return head.includes(0) && !isStartOfUtf8(content) && head.some(isBinaryControlCharacter) ? "binary" : "text";
    }
    for (let index = 2; index + 1 < head.length; index += 2) {
        if (head[index] === 0 && head[index + 1] === 0) {
            return "binary";
        }
    }
    return "text";
};
/**
 * Return the bytes of a text file in UTF-8, which the keyword scan and the rules read.
 *
 * Only a file that starts with the byte order mark of UTF-16 is converted, and the result starts with that of UTF-8.
 * The bytes of any other file are returned as they are: no encoding is guessed.
 * A lone surrogate becomes U+FFFD, so the content has the same number of UTF-16 code units as the file.
 */
export const toUtf8Bytes = (content: Buffer): Buffer => {
    const encoding = detectUtf16(content);
    if (encoding === undefined) {
        return content;
    }
    // Convert a part at a time, because a large file can be longer than the longest string
    const parts: Buffer[] = [];
    const contentEnd = content.length - (content.length % 2);
    let start = 0;
    while (start < contentEnd) {
        let end = Math.min(start + UTF16_CONVERT_UNITS * 2, contentEnd);
        const lastUnit = encoding === "utf-16le" ? content.readUInt16LE(end - 2) : content.readUInt16BE(end - 2);
        if (end < contentEnd && lastUnit >= 0xd800 && lastUnit <= 0xdbff) {
            // Do not divide a surrogate pair
            end -= 2;
        }
        const part = content.subarray(start, end);
        // `swap16()` changes the buffer, so copy the part
        parts.push(Buffer.from((encoding === "utf-16le" ? part : Buffer.from(part).swap16()).toString("utf16le")));
        start = end;
    }
    return Buffer.concat(parts);
};
/**
 * Define `contentBytes` of the source as a non-enumerable property.
 * So `JSON.stringify(source)` and `{ ...source }` do not include the bytes, as before `contentBytes` is added.
 */
const defineContentBytes = (
    source: SecretLintRawSource,
    getContentBytes: () => Uint8Array | undefined,
): SecretLintRawSource => {
    return Object.defineProperty(source, "contentBytes", {
        get: getContentBytes,
        enumerable: false,
        configurable: true,
    });
};
/**
 * Create a source that gets its bytes from `getBuffer`.
 * Decoding the content as UTF-8 costs more than scanning the bytes for the keywords of the rules,
 * and most files have no keyword. So the bytes are decoded when `content` is accessed first.
 */
const createSourceOfBuffer = (
    filePath: string,
    contentType: SecretLintRawSource["contentType"],
    getBuffer: () => Buffer,
): SecretLintRawSource => {
    let decodedContent: string | undefined;
    return defineContentBytes(
        {
            filePath,
            get content(): string {
                decodedContent ??= getBuffer().toString();
                return decodedContent;
            },
            ext: path.extname(filePath),
            contentType,
        },
        getBuffer,
    );
};
export const createRawSource = async (filePath: string): Promise<SecretLintRawSource> => {
    // Use readFileSync instead of fs/promises's readFile.
    // fs/promises's readFile needs several round trips to the thread pool (open, fstat, read, close) per file,
    // and it is much slower than readFileSync when reading many small files.
    // https://github.com/nodejs/node/issues/37583
    return createRawSourceFromBytes(filePath, fs.readFileSync(filePath));
};

/**
 * Create the source of a file from the bytes that the caller read.
 * The source keeps the bytes, and decodes them lazily when `content` is accessed.
 * Text in UTF-16 with a byte order mark is converted to UTF-8, and `contentBytes` has the converted bytes.
 */
export const createRawSourceFromBytes = (
    filePath: string,
    bytes: Uint8Array,
    detectedContentType?: SecretLintRawSource["contentType"],
): SecretLintRawSource => {
    const buffer = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    // The caller passes the content type if it detected the type from the same bytes
    const contentType = detectedContentType ?? detectContentType(filePath, buffer);
    const contentBytes = contentType === "binary" ? buffer : toUtf8Bytes(buffer);
    return createSourceOfBuffer(filePath, contentType, () => contentBytes);
};

/**
 * Create the source of a file whose content type is already known, without reading the file.
 * The file is read once, when a rule accesses `content` or `contentBytes` first.
 *
 * If the read fails, the content is empty and `onReadError` gets the error, so that the caller can report the file.
 * The access does not throw, because a rule could catch the error and nobody would know that the file was not checked.
 */
export const createLazyRawSource = (
    filePath: string,
    contentType: SecretLintRawSource["contentType"],
    onReadError: (error: unknown) => void,
): SecretLintRawSource => {
    let buffer: Buffer | undefined;
    return createSourceOfBuffer(filePath, contentType, () => {
        if (buffer === undefined) {
            try {
                const bytes = fs.readFileSync(filePath);
                buffer = contentType === "binary" ? bytes : toUtf8Bytes(bytes);
            } catch (error) {
                buffer = Buffer.alloc(0);
                onReadError(error);
            }
        }
        return buffer;
    });
};

/**
 * Read a file and return the source for linting. See {@link createFileSourceReader}.
 */
export type FileSourceReader = (filePath: string) => SecretLintRawSource;
const INITIAL_BUFFER_SIZE = 64 * 1024;
/**
 * A file larger than this size is read into its own buffer, and the shared buffer does not grow for it.
 */
const MAX_SHARED_BUFFER_SIZE = 16 * 1024 * 1024;
/**
 * Create a reader that reads files for linting many files.
 *
 * `createRawSource()` allocates a buffer for each file and the source keeps it.
 * The reader reads each file into one shared buffer instead, so linting many files does not allocate for each file
 * and does not keep the content of all files in memory.
 *
 * The source is for linting a file at a time:
 *
 * - `contentBytes` of the source is the shared buffer, or the converted bytes for text in UTF-16. It is available until the reader reads the next file,
 *   and it is `undefined` after that. `lintSource()` scans it at the start of the call.
 * - `content` of the source decodes the bytes when it is accessed first, and it is cached.
 *   `lintSource()` reads it while linting only if a rule needs the content or the result has messages.
 *   If it is accessed first after the reader has read the next file, it throws:
 *   the reader does not read the file again, because the file may have been changed after the lint.
 */
export const createFileSourceReader = (): FileSourceReader => {
    let sharedBuffer = Buffer.allocUnsafe(INITIAL_BUFFER_SIZE);
    // the number of files that the reader has read. It tells whether the shared buffer still has a file.
    let generation = 0;
    const readFile = (filePath: string): Buffer => {
        const fd = fs.openSync(filePath, "r");
        try {
            const stat = fs.fstatSync(fd);
            let buffer = sharedBuffer;
            let length = 0;
            while (true) {
                if (length === buffer.length) {
                    const grown = Buffer.allocUnsafe(buffer.length * 2);
                    buffer.copy(grown, 0, 0, length);
                    buffer = grown;
                }
                // Only a read of 0 bytes is the end of the file.
                // A short read is not: files such as /proc/* return less than requested before the end
                const bytesRead = fs.readSync(fd, buffer, length, buffer.length - length, null);
                if (bytesRead === 0) {
                    break;
                }
                length += bytesRead;
                // The file has `stat.size` bytes, so do not call read again only to get 0.
                // Files such as /proc/* have the size 0, and they are read to the end.
                if (length === stat.size) {
                    break;
                }
            }
            if (buffer.length <= MAX_SHARED_BUFFER_SIZE) {
                sharedBuffer = buffer;
            }
            return buffer.subarray(0, length);
        } finally {
            fs.closeSync(fd);
        }
    };
    return (filePath: string): SecretLintRawSource => {
        generation++;
        const sourceGeneration = generation;
        const fileBytes = readFile(filePath);
        const contentType = detectContentType(filePath, fileBytes);
        const bytes = contentType === "binary" ? fileBytes : toUtf8Bytes(fileBytes);
        let decodedContent: string | undefined;
        const source: SecretLintRawSource = {
            filePath,
            get content(): string {
                if (decodedContent !== undefined) {
                    return decodedContent;
                }
                if (generation !== sourceGeneration) {
                    throw new Error(
                        `The content is not available after the reader has read the next file: ${filePath}`,
                    );
                }
                decodedContent = bytes.toString();
                return decodedContent;
            },
            ext: path.extname(filePath),
            contentType,
        };
        return defineContentBytes(source, () => (generation === sourceGeneration ? bytes : undefined));
    };
};
