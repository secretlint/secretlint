import fs from "node:fs";
import path from "node:path";
import type { SecretLintRawSource } from "@secretlint/types";

/**
 * The number of bytes at the start of a file that decide its content type. It is the same number as Git has
 */
const CONTENT_TYPE_CHECK_SIZE = 8000;
/**
 * Detect the content type of a file from its bytes, in the same way as Git:
 * a file that has a NUL byte near the start is binary, and any other file is text.
 *
 * The file name is not used, because an extension does not tell whether the content can be read as text.
 * The bytes do not have to be valid UTF-8: a source file in another encoding can still have a secret in ASCII.
 */
export const detectContentType = (_filePath: string, content: Buffer): SecretLintRawSource["contentType"] => {
    return content.subarray(0, CONTENT_TYPE_CHECK_SIZE).includes(0) ? "binary" : "text";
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
export const createRawSource = async (filePath: string): Promise<SecretLintRawSource> => {
    // Use readFileSync instead of fs/promises's readFile.
    // fs/promises's readFile needs several round trips to the thread pool (open, fstat, read, close) per file,
    // and it is much slower than readFileSync when reading many small files.
    // https://github.com/nodejs/node/issues/37583
    const buffer = fs.readFileSync(filePath);
    const contentType = detectContentType(filePath, buffer);
    // Decoding the content as UTF-8 costs more than scanning the bytes for the keywords of the rules,
    // and most files have no keyword. So pass the bytes, and decode them lazily when `content` is accessed.
    let decodedContent: string | undefined;
    return defineContentBytes(
        {
            filePath,
            get content(): string {
                if (decodedContent === undefined) {
                    decodedContent = buffer.toString();
                }
                return decodedContent;
            },
            ext: path.extname(filePath),
            contentType,
        },
        () => buffer,
    );
};

/**
 * Create the source of a file from the bytes that the caller read.
 * The source keeps the bytes, and decodes them lazily when `content` is accessed.
 */
export const createRawSourceFromBytes = (
    filePath: string,
    bytes: Uint8Array,
    detectedContentType?: SecretLintRawSource["contentType"],
): SecretLintRawSource => {
    const buffer = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    // The caller passes the content type if it detected the type from the same bytes
    const contentType = detectedContentType ?? detectContentType(filePath, buffer);
    let decodedContent: string | undefined;
    return defineContentBytes(
        {
            filePath,
            get content(): string {
                if (decodedContent === undefined) {
                    decodedContent = buffer.toString();
                }
                return decodedContent;
            },
            ext: path.extname(filePath),
            contentType,
        },
        () => buffer,
    );
};

/**
 * Create the source of a file whose content type is already known, without reading the file.
 * The file is read once, when `content` or `contentBytes` is accessed first. That access throws if it can not be read,
 * and the error has the path of the file as `path`.
 */
export const createLazyRawSource = (
    filePath: string,
    contentType: SecretLintRawSource["contentType"],
): SecretLintRawSource => {
    let buffer: Buffer | undefined;
    const readBuffer = (): Buffer => {
        if (buffer === undefined) {
            try {
                buffer = fs.readFileSync(filePath);
            } catch (error) {
                // Node.js sets `path` only if the open of the file fails. The caller of a rule needs `path`
                // to know which file the error is of, so set it also if the read after the open fails
                if (error instanceof Error && !("path" in error)) {
                    Object.assign(error, { path: filePath });
                }
                throw error;
            }
        }
        return buffer;
    };
    let decodedContent: string | undefined;
    return defineContentBytes(
        {
            filePath,
            get content(): string {
                decodedContent ??= readBuffer().toString();
                return decodedContent;
            },
            ext: path.extname(filePath),
            contentType,
        },
        readBuffer,
    );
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
 * - `contentBytes` of the source is the shared buffer. It is available until the reader reads the next file,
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
        let bytes: Buffer | undefined = readFile(filePath);
        const contentType = detectContentType(filePath, bytes);
        let decodedContent: string | undefined;
        const source: SecretLintRawSource = {
            filePath,
            get content(): string {
                if (decodedContent !== undefined) {
                    return decodedContent;
                }
                if (bytes === undefined || generation !== sourceGeneration) {
                    throw new Error(
                        `The content is not available after the reader has read the next file: ${filePath}`,
                    );
                }
                decodedContent = bytes.toString();
                bytes = undefined;
                return decodedContent;
            },
            ext: path.extname(filePath),
            contentType,
        };
        return defineContentBytes(source, () => (generation === sourceGeneration ? bytes : undefined));
    };
};
