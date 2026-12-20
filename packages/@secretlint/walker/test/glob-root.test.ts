import { describe, it, expect } from "vitest";
import { splitGlobRoot, isDynamicPattern, simplifyBelowRoot } from "../src/glob-root.js";

describe("isDynamicPattern", () => {
    it("returns true for *", () => {
        expect(isDynamicPattern("src/*.ts")).toBe(true);
    });
    it("returns true for **", () => {
        expect(isDynamicPattern("**/*.ini")).toBe(true);
    });
    it("returns true for ?", () => {
        expect(isDynamicPattern("file?.txt")).toBe(true);
    });
    it("returns true for braces", () => {
        expect(isDynamicPattern("file.{js,ts}")).toBe(true);
    });
    it("returns true for character class", () => {
        expect(isDynamicPattern("file[12].txt")).toBe(true);
    });
    it("returns false for static path", () => {
        expect(isDynamicPattern("src/foo.ts")).toBe(false);
    });
    it("returns false for empty string", () => {
        expect(isDynamicPattern("")).toBe(false);
    });
});

describe("splitGlobRoot", () => {
    it("extracts static prefix before glob", () => {
        expect(splitGlobRoot("src/**/*.ini")).toEqual({ rootDir: "src", matchPattern: "**/*.ini" });
    });
    it("returns empty rootDir when leading **", () => {
        expect(splitGlobRoot("**/*.ini")).toEqual({ rootDir: "", matchPattern: "**/*.ini" });
    });
    it("handles deeper static prefix", () => {
        expect(splitGlobRoot("a/b/c/**/*.ts")).toEqual({ rootDir: "a/b/c", matchPattern: "**/*.ts" });
    });
    it("handles brace at first segment", () => {
        expect(splitGlobRoot("{src,test}/**/*.ts")).toEqual({ rootDir: "", matchPattern: "{src,test}/**/*.ts" });
    });
    it("handles single-segment glob", () => {
        expect(splitGlobRoot("*.ts")).toEqual({ rootDir: "", matchPattern: "*.ts" });
    });
    it("handles static path (no glob chars)", () => {
        expect(splitGlobRoot("src/foo.ts")).toEqual({ rootDir: "src", matchPattern: "foo.ts" });
    });
});

describe("splitGlobRoot - the root of the file system", () => {
    it("keeps / when the first segment has glob characters", () => {
        expect(splitGlobRoot("/*.md")).toEqual({ rootDir: "/", matchPattern: "*.md" });
        expect(splitGlobRoot("/{a,b}/*.md")).toEqual({ rootDir: "/", matchPattern: "{a,b}/*.md" });
    });
    it("keeps / of a static path in the root", () => {
        expect(splitGlobRoot("/a")).toEqual({ rootDir: "/", matchPattern: "a" });
    });
    it("keeps the drive root on Windows", () => {
        expect(splitGlobRoot("C:/*.md")).toEqual({ rootDir: "C:/", matchPattern: "*.md" });
    });
    it("keeps a deeper absolute prefix", () => {
        expect(splitGlobRoot("/tmp/*.md")).toEqual({ rootDir: "/tmp", matchPattern: "*.md" });
    });
});

describe("simplifyBelowRoot", () => {
    it("removes `..` with the segment before it", () => {
        expect(simplifyBelowRoot("docs/*/../**/*.md")).toBe("docs/**/*.md");
    });
    it("keeps a UNC share", () => {
        expect(simplifyBelowRoot("//server/share/src/*.ts")).toBe("//server/share/src/*.ts");
        expect(splitGlobRoot(simplifyBelowRoot("//server/share/src/*.ts")).rootDir).toBe("//server/share/src");
    });
    it("does not let `..` remove a drive", () => {
        expect(simplifyBelowRoot("D:/../src/*.ts")).toBe("D:/../src/*.ts");
        expect(simplifyBelowRoot("D:/a/*/../*.ts")).toBe("D:/a/*.ts");
    });
    it("keeps / of an absolute pattern", () => {
        expect(simplifyBelowRoot("/a/*/../*.md")).toBe("/a/*.md");
        expect(simplifyBelowRoot("/*.md")).toBe("/*.md");
    });
});

describe("simplifyBelowRoot - slashes at the start", () => {
    it("reads a share with a glob character as a path from /", () => {
        expect(simplifyBelowRoot("//home/*/../**/*.md")).toBe("/home/**/*.md");
    });
    it("does not make a UNC share from three slashes", () => {
        expect(simplifyBelowRoot("///projects/app/*.ts")).toBe("/projects/app/*.ts");
    });
});

describe("simplifyBelowRoot - a UNC share with parentheses", () => {
    it("keeps a share whose name has ( and )", () => {
        expect(simplifyBelowRoot("//server/Team (Docs)/a/*/../*.md")).toBe("//server/Team (Docs)/a/*.md");
        expect(splitGlobRoot(simplifyBelowRoot("//server/Team (Docs)/*.md")).rootDir).toBe("//server/Team (Docs)");
    });
    it("does not keep a share whose name is an extglob", () => {
        expect(simplifyBelowRoot("//server/@(a|b)/*/../*.md")).toBe("/server/@(a|b)/*.md");
    });
});
