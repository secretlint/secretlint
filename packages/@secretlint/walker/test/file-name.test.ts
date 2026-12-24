import { describe, expect, it } from "vitest";
import { decodeBytes, toDisplayPath, toFileSystemPath } from "../src/file-name.js";

describe("file name", () => {
    const names: [string, number[], string][] = [
        ["ASCII", [0x61], "a"],
        ["UTF-8", [...Buffer.from("日本語😀é")], "日本語😀é"],
        ["U+FFFD as a character", [0xef, 0xbf, 0xbd], "\uFFFD"],
        ["Latin-1", [0x63, 0x61, 0x66, 0xe9, 0x2e, 0x74], "caf\\xE9.t"],
        ["Shift_JIS", [0x93, 0xfa, 0x96, 0x7b], "\\x93\\xFA\\x96{"],
        ["an invalid byte after an emoji", [...Buffer.from("😀"), 0x80, 0x61], "😀\\x80a"],
        ["a UTF-8 character that is cut", [0xe6, 0x97, 0x61, 0xe6], "\\xE6\\x97a\\xE6"],
        ["an overlong form", [0xc0, 0xaf], "\\xC0\\xAF"],
        ["the bytes of a surrogate", [0xed, 0xb3, 0xa9], "\\xED\\xB3\\xA9"],
        ["U+FFFD and an invalid byte", [0xef, 0xbf, 0xbd, 0xff], "\uFFFD\\xFF"],
    ];
    for (const [title, bytes, display] of names) {
        it(`keeps the bytes and has a text to show: ${title}`, () => {
            const decoded = decodeBytes(Buffer.from(bytes));
            expect([...Buffer.from(toFileSystemPath(decoded))]).toEqual(bytes);
            expect(toDisplayPath(decoded)).toBe(display);
        });
    }
    it("keeps any bytes", () => {
        const all = Buffer.from(Array.from({ length: 4096 }, (_, index) => (index * 7919 + (index >> 3)) & 0xff));
        expect(Buffer.from(toFileSystemPath(decodeBytes(all))).equals(all)).toBe(true);
    });
    it.skipIf(process.platform === "win32")(
        "has a different text for a name that has the characters of an escape",
        () => {
            expect(toDisplayPath("caf\\xE9.txt")).toBe("caf\\x5CxE9.txt");
            expect(toDisplayPath("a\\b\\xyz.txt")).toBe("a\\b\\xyz.txt");
            expect(toDisplayPath("\\xE9\udce9")).toBe("\\x5CxE9\\xE9");
        },
    );
    it("does not change a string that is valid", () => {
        expect(toFileSystemPath("/a/日本.txt")).toBe("/a/日本.txt");
    });
});
