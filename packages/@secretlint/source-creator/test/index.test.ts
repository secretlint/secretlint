import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert";
import {
    createFileSourceReader,
    createLazyRawSource,
    createRawSource,
    detectContentType,
    toUtf8Bytes,
} from "../src/index.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const utf16le = (content: string) => Buffer.from(content, "utf16le");
const utf16be = (content: string) => utf16le(content).swap16();
const fixturesDir = path.join(__dirname, "snapshots");
const createSnapshotReplacer = () => {
    return (key: string, value: any) => {
        if (key === "content") {
            return "[SNIP]";
        }
        if (typeof value === "string") {
            return (
                value
                    // replace snapshotsDir to [SNAPSHOT]
                    .replace(fixturesDir, "[SNAPSHOT]")
                    .replace(/\\/g, "/")
            );
        }
        return value;
    };
};

describe("@secretlint/source-creator", () => {
    fs.readdirSync(fixturesDir, { withFileTypes: true })
        .filter((dirent) => dirent.isDirectory())
        .map((dirent) => {
            const normalizedTestName = dirent.name;
            it(`test ${normalizedTestName}`, async (t) => {
                const fixtureDir = path.join(fixturesDir, normalizedTestName);
                const actualFilePath = fs.readdirSync(fixtureDir).find((filePath) => {
                    return filePath.startsWith("input");
                });
                if (!actualFilePath) {
                    throw new Error("should put input.* file");
                }
                const actual = await createRawSource(path.join(fixtureDir, actualFilePath));
                const expectedFilePath = path.join(fixtureDir, "output.json");
                // Usage: update snapshots
                // UPDATE_SNAPSHOT=1 npm test
                if (!fs.existsSync(expectedFilePath) || process.env.UPDATE_SNAPSHOT) {
                    fs.writeFileSync(expectedFilePath, JSON.stringify(actual, createSnapshotReplacer(), 4));
                    t.skip(); // skip when updating snapshots
                    return;
                }
                // compare input and output
                const expected = JSON.parse(fs.readFileSync(expectedFilePath, "utf-8"));
                assert.deepStrictEqual(JSON.parse(JSON.stringify(actual, createSnapshotReplacer())), expected);
            });
        });
});

describe("detectContentType", () => {
    it("is text if the content has no NUL byte, whatever the extension is", () => {
        assert.strictEqual(detectContentType("a.txt", Buffer.from("text")), "text");
        assert.strictEqual(detectContentType("a.png", Buffer.from("text")), "text");
        assert.strictEqual(detectContentType("no-extension", Buffer.from("日本語")), "text");
        assert.strictEqual(detectContentType("empty.png", Buffer.alloc(0)), "text");
    });
    it("is binary if the content has a NUL byte and another control character, and is not valid UTF-8", () => {
        // The signature, and the chunk that has a width and a height of 16
        const pngStart = Buffer.concat([
            Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d]),
            Buffer.from("IHDR"),
            Buffer.from([0, 0, 0, 0x10, 0, 0, 0, 0x10]),
        ]);
        assert.strictEqual(detectContentType("a.png", pngStart), "binary");
        assert.strictEqual(detectContentType("a.txt", pngStart), "binary");
        assert.strictEqual(detectContentType("no-extension", pngStart), "binary");
    });
    it("is text if the content has a NUL byte but is valid UTF-8", () => {
        assert.strictEqual(detectContentType("server-key.pem", Buffer.from("-----END KEY-----\n\0")), "text");
        assert.strictEqual(detectContentType("key.ts", Buffer.from("const key = `${a}\0${b}`; // 日本語")), "text");
        // PowerShell 5.1 appends UTF-16 with `>>`
        const appended = Buffer.concat([Buffer.from("A=1\r\n"), utf16le("B=2\r\n")]);
        assert.strictEqual(detectContentType(".env", appended), "text");
    });
    it("is text if the content has a NUL byte and is not valid UTF-8, but has no other control character", () => {
        // "あ" in Shift_JIS, and the control characters that text can have
        const text = Buffer.from([0x82, 0xa0, 0x07, 0x08, 0x09, 0x0a, 0x0b, 0x0c, 0x0d, 0x0e, 0x0f, 0x1a, 0x1b, 0x7f]);
        assert.strictEqual(detectContentType("sjis.txt", Buffer.concat([text, Buffer.from([0])])), "text");
        for (const control of [0x01, 0x06, 0x10, 0x19, 0x1c, 0x1f]) {
            const content = Buffer.concat([text, Buffer.from([0, control])]);
            assert.strictEqual(detectContentType("a.txt", content), "binary");
            // All conditions are necessary
            assert.strictEqual(detectContentType("a.txt", Buffer.concat([text, Buffer.from([control])])), "text");
            assert.strictEqual(detectContentType("a.txt", Buffer.from([0x61, 0, control])), "text");
        }
    });
    it("is text if the content is UTF-16 with a byte order mark", () => {
        assert.strictEqual(detectContentType("le.txt", utf16le("\ufefftext")), "text");
        assert.strictEqual(detectContentType("be.txt", utf16be("\ufefftext")), "text");
        // The bytes 00 00 in "aĀ" in little endian are halves of 2 characters, not a NUL character
        assert.strictEqual(detectContentType("le.txt", utf16le("\ufeffa\u0100")), "text");
        assert.strictEqual(detectContentType("bom-only.txt", utf16le("\ufeff")), "text");
    });
    it("does not guess UTF-16 without a byte order mark", () => {
        // ASCII characters in UTF-16 are also valid UTF-8 with NUL bytes
        assert.strictEqual(detectContentType("le.txt", utf16le("text")), "text");
        assert.strictEqual(detectContentType("be.txt", utf16be("text")), "text");
    });
    it("is binary if the content has a NUL character after the byte order mark of UTF-16", () => {
        assert.strictEqual(detectContentType("le.txt", utf16le("\ufeffa\0b")), "binary");
        assert.strictEqual(detectContentType("be.txt", utf16be("\ufeffa\0b")), "binary");
        const utf32le = Buffer.from([0xff, 0xfe, 0, 0, 0x61, 0, 0, 0]);
        assert.strictEqual(detectContentType("utf32le.txt", utf32le), "binary");
    });
    it("is text if the content is not valid UTF-8 but has no NUL byte", () => {
        // "あ" in Shift_JIS
        assert.strictEqual(detectContentType("sjis.txt", Buffer.from([0x82, 0xa0, 0x0a])), "text");
    });
    it("checks only the first 8000 bytes", () => {
        const content = Buffer.alloc(8001, "a");
        content[0] = 0xff;
        content[1] = 0x01;
        content[8000] = 0;
        assert.strictEqual(detectContentType("a.txt", content), "text");
        content[7999] = 0;
        assert.strictEqual(detectContentType("a.txt", content), "binary");
    });
    it("is text if the end of the checked bytes divides a character", () => {
        for (const character of ["é", "あ", "😀"]) {
            for (let bytesBefore = 1; bytesBefore < Buffer.byteLength(character); bytesBefore++) {
                const start = Buffer.alloc(8000 - bytesBefore, "a");
                start[0] = 0;
                start[1] = 0x01;
                const content = Buffer.concat([start, Buffer.from(character)]);
                assert.strictEqual(detectContentType("a.txt", content), "text");
                // The same bytes are not valid at the end of a file
                assert.strictEqual(detectContentType("a.txt", content.subarray(0, 8000)), "binary");
            }
        }
    });
});

describe("toUtf8Bytes", () => {
    it("converts only UTF-16 with a byte order mark, and does not change the input", () => {
        const text = "\ufeffA=1\r\n秘密 😀\n";
        for (const encode of [utf16le, utf16be]) {
            const input = encode(text);
            assert.strictEqual(toUtf8Bytes(input).toString(), text);
            assert.deepStrictEqual(input, encode(text));
        }
        const others = [Buffer.from(text), Buffer.from([0x82, 0xa0]), utf16le("text"), Buffer.alloc(0)];
        others.forEach((bytes) => assert.strictEqual(toUtf8Bytes(bytes), bytes));
    });
    it("does not divide a surrogate pair of a large content", () => {
        // One of them has a pair over the end of each part of the conversion
        for (const before of ["", "a"]) {
            const text = `\ufeff${before}${"😀".repeat(200 * 1024)}`;
            assert.ok(toUtf8Bytes(utf16le(text)).equals(Buffer.from(text)));
            assert.ok(toUtf8Bytes(utf16be(text)).equals(Buffer.from(text)));
        }
    });
    it("keeps the number of code units with a lone surrogate, and ignores half of a character at the end", () => {
        const input = Buffer.concat([utf16le("\ufeffa\ud83db"), Buffer.from([0x63])]);
        assert.strictEqual(toUtf8Bytes(input).toString(), "\ufeffa\ufffdb");
    });
});

describe("a source of a file in UTF-16", () => {
    it("has the content and the bytes in UTF-8", async () => {
        const dir = fs.mkdtempSync(path.join(os.tmpdir(), "secretlint-utf16-"));
        try {
            const text = "\ufeffTOKEN=秘密\n";
            for (const encode of [utf16le, utf16be]) {
                const filePath = path.join(dir, ".env");
                fs.writeFileSync(filePath, encode(text));
                const sources = [
                    await createRawSource(filePath),
                    createFileSourceReader()(filePath),
                    createLazyRawSource(filePath, "text", assert.fail),
                ];
                for (const source of sources) {
                    assert.strictEqual(source.contentType, "text");
                    assert.deepStrictEqual(Buffer.from(source.contentBytes as Uint8Array), Buffer.from(text));
                    assert.strictEqual(source.content, text);
                }
            }
        } finally {
            fs.rmSync(dir, { recursive: true, force: true });
        }
    });
});

describe("createRawSource content", () => {
    it("decodes binary content as UTF-8 when it is accessed", async () => {
        const filePath = path.join(fixturesDir, "image", "input.png");
        const rawSource = await createRawSource(filePath);
        assert.strictEqual(rawSource.contentType, "binary");
        assert.strictEqual(rawSource.content, fs.readFileSync(filePath).toString());
    });
    it("decodes text content as UTF-8", async () => {
        const fixtureDir = path.join(fixturesDir, "txt");
        const inputFile = fs.readdirSync(fixtureDir).find((filePath) => filePath.startsWith("input"));
        assert.ok(inputFile);
        const filePath = path.join(fixtureDir, inputFile);
        const rawSource = await createRawSource(filePath);
        assert.strictEqual(rawSource.contentType, "text");
        assert.strictEqual(rawSource.content, fs.readFileSync(filePath, "utf-8"));
    });
});

describe("createRawSource contentBytes", () => {
    it("has the bytes of the file as a non-enumerable property", async () => {
        const filePath = path.join(fixturesDir, "image", "input.png");
        const rawSource = await createRawSource(filePath);
        assert.deepStrictEqual(Buffer.from(rawSource.contentBytes as Uint8Array), fs.readFileSync(filePath));
        assert.ok(!Object.keys(rawSource).includes("contentBytes"));
        assert.ok(!("contentBytes" in JSON.parse(JSON.stringify({ ...rawSource, content: "" }))));
    });
});

describe("createFileSourceReader", () => {
    const listInputFiles = () => {
        return fs
            .readdirSync(fixturesDir, { withFileTypes: true })
            .filter((dirent) => dirent.isDirectory())
            .map((dirent) => {
                const fixtureDir = path.join(fixturesDir, dirent.name);
                const inputFile = fs.readdirSync(fixtureDir).find((filePath) => filePath.startsWith("input"));
                return path.join(fixtureDir, inputFile as string);
            });
    };
    it("returns the same source as createRawSource", async () => {
        const readFileSource = createFileSourceReader();
        for (const filePath of listInputFiles()) {
            const expected = await createRawSource(filePath);
            const actual = readFileSource(filePath);
            assert.deepStrictEqual(Buffer.from(actual.contentBytes as Uint8Array), fs.readFileSync(filePath));
            assert.strictEqual(actual.content, expected.content);
            assert.deepStrictEqual({ ...actual }, { ...expected });
        }
    });
    it("keeps the decoded content after reading the next file, but not contentBytes", () => {
        const readFileSource = createFileSourceReader();
        const filePaths = listInputFiles();
        const sources = filePaths.map((filePath) => {
            const source = readFileSource(filePath);
            assert.ok(source.contentBytes !== undefined);
            // decode the content while the reader has the file
            assert.strictEqual(source.content, fs.readFileSync(filePath).toString());
            return source;
        });
        sources.forEach((source, index) => {
            const filePath = filePaths[index] as string;
            // The reader still has the last file, also after its content was decoded
            const isLast = index === sources.length - 1;
            assert.strictEqual(source.contentBytes === undefined, !isLast);
            // content is cached
            assert.strictEqual(source.content, fs.readFileSync(filePath).toString());
        });
    });
    it("reads a file larger than the initial buffer, and an empty file", () => {
        const readFileSource = createFileSourceReader();
        const dir = fs.mkdtempSync(path.join(fixturesDir, "..", ".tmp-reader-"));
        try {
            const largeFilePath = path.join(dir, "large.txt");
            const emptyFilePath = path.join(dir, "empty.txt");
            const largeContent = "0123456789abcdef\n".repeat(20000);
            fs.writeFileSync(largeFilePath, largeContent);
            fs.writeFileSync(emptyFilePath, "");
            const large = readFileSource(largeFilePath);
            assert.strictEqual(large.contentBytes?.length, largeContent.length);
            assert.strictEqual(large.content, largeContent);
            const empty = readFileSource(emptyFilePath);
            assert.strictEqual(empty.contentBytes?.length, 0);
            assert.strictEqual(empty.content, "");
            // the shared buffer has grown. A small file is still read correctly
            const again = readFileSource(largeFilePath);
            assert.strictEqual(again.content, largeContent);
        } finally {
            fs.rmSync(dir, { recursive: true, force: true });
        }
    });
    it("throws if the file does not exist", () => {
        const readFileSource = createFileSourceReader();
        assert.throws(() => readFileSource(path.join(fixturesDir, "not-found.txt")), /ENOENT/);
    });
    it("throws if the content is read first after reading the next file", () => {
        const readFileSource = createFileSourceReader();
        const dir = fs.mkdtempSync(path.join(fixturesDir, "..", ".tmp-reader-"));
        try {
            const filePath = path.join(dir, "first.txt");
            const otherFilePath = path.join(dir, "other.txt");
            fs.writeFileSync(filePath, "first content");
            fs.writeFileSync(otherFilePath, "other");
            const source = readFileSource(filePath);
            const other = readFileSource(otherFilePath);
            // the reader does not read the file again: the file may have been changed after the lint
            assert.throws(() => source.content, /The content is not available after the reader has read the next file/);
            assert.strictEqual(other.content, "other");
        } finally {
            fs.rmSync(dir, { recursive: true, force: true });
        }
    });
});
describe("createLazyRawSource", () => {
    it("reads the file only when the content is accessed, and only once", () => {
        const dir = fs.mkdtempSync(path.join(fixturesDir, "..", ".tmp-lazy-"));
        try {
            const filePath = path.join(dir, "file.bin");
            const errors: unknown[] = [];
            // The file does not exist yet
            const source = createLazyRawSource(filePath, "binary", (error) => errors.push(error));
            assert.strictEqual(source.contentType, "binary");
            assert.strictEqual(source.ext, ".bin");
            fs.writeFileSync(filePath, "a\0b");
            assert.deepStrictEqual(Buffer.from(source.contentBytes ?? []), Buffer.from("a\0b"));
            fs.writeFileSync(filePath, "changed");
            assert.strictEqual(source.content, "a\0b");
            assert.deepStrictEqual(errors, []);
        } finally {
            fs.rmSync(dir, { recursive: true, force: true });
        }
    });
    it("tells the error of the read once, and has an empty content", () => {
        const errors: unknown[] = [];
        // A directory can be opened on Linux and macOS, and its read fails. On Windows the open fails
        const source = createLazyRawSource(fixturesDir, "binary", (error) => errors.push(error));
        assert.deepStrictEqual(errors, []);
        assert.strictEqual(source.contentBytes?.byteLength, 0);
        assert.strictEqual(source.content, "");
        assert.strictEqual(errors.length, 1);
        assert.ok(["EISDIR", "EPERM", "EACCES"].includes((errors[0] as NodeJS.ErrnoException).code ?? ""));
    });
});
