import assert from "node:assert";
import { secretLintProfiler } from "@secretlint/profiler";
import type { SecretLintRuleCreator } from "@secretlint/types";
import { lintSource } from "../src/index.js";

const patternRule: SecretLintRuleCreator = {
    messages: {},
    meta: {
        id: "@secretlint/secretlint-rule-profile-pattern",
        recommended: false,
        type: "scanner",
        supportedContentTypes: ["text"],
    },
    patterns: [
        {
            pattern: /SECRET_[0-9]+/g,
            keywords: ["SECRET_"],
            scope: "line",
            report(match, context) {
                context.report({ message: "found", range: match.range });
            },
        },
    ],
};
const asyncRule: SecretLintRuleCreator = {
    messages: {},
    meta: {
        id: "@secretlint/secretlint-rule-profile-async",
        recommended: false,
        type: "scanner",
        supportedContentTypes: ["text"],
    },
    create() {
        return {
            async file() {
                await new Promise((resolve) => setTimeout(resolve, 5));
            },
        };
    },
};
const lint = (content: string, filePath: string) => {
    return lintSource({
        source: { content, filePath, contentType: "text" },
        options: {
            config: {
                rules: [
                    // the id of the config is a short id
                    { id: "profile-pattern", rule: patternRule },
                    { id: "profile-async", rule: asyncRule },
                ],
            },
        },
    });
};
describe("profile", () => {
    beforeEach(() => {
        secretLintProfiler.setEnabled(true);
    });
    afterEach(() => {
        // reset the shared profiler state for other tests
        secretLintProfiler.setEnabled(false);
    });
    it("should record the keyword scan, the patterns, and the rules by the id of the rule", async () => {
        await lint("a\nSECRET_1 SECRET_2\nSECRET_x\n", "/path/to/file");
        const stats = secretLintProfiler.getStats();
        const statOf = (type: string, id?: string) => stats.find((stat) => stat.type === type && stat.id === id);
        const patternId = "@secretlint/secretlint-rule-profile-pattern#0 /SECRET_[0-9]+/g";
        assert.strictEqual(statOf("@core>keyword-scan")?.count, 1);
        // the pattern runs on the two lines that have the keyword
        assert.strictEqual(statOf("@core>pattern", patternId)?.count, 2);
        assert.strictEqual(statOf("@core>pattern-match", patternId)?.count, 2);
        assert.strictEqual(statOf("@core>rule-handler", "@secretlint/secretlint-rule-profile-pattern")?.count, 1);
        assert.strictEqual(statOf("@core>rule-handler", "@secretlint/secretlint-rule-profile-async")?.count, 1);
        assert.strictEqual(statOf("@core>lint", "/path/to/file")?.count, 1);
    });
    it("should count the places of a keyword with a guard, and the places where the guard is met", async () => {
        const guardedRule: SecretLintRuleCreator = {
            messages: {},
            meta: { id: "profile-guard", recommended: false, type: "scanner", supportedContentTypes: ["text"] },
            patterns: [
                {
                    pattern: /00[A-Za-z0-9]{8}/g,
                    keywords: [{ keyword: "00", after: "[A-Za-z0-9]{8,}" }],
                    scope: "line",
                    report(match, context) {
                        context.report({ message: "found", range: match.range });
                    },
                },
            ],
        };
        const content = "100\ntime = 00:00:00\nkey = 00abcdEF12\n";
        const config = { rules: [{ id: "profile-guard", rule: guardedRule }] };
        // The bytes are scanned, and then the string is scanned for the patterns. The places are counted once
        await lintSource({
            source: { content, contentBytes: new TextEncoder().encode(content), filePath: "/a", contentType: "text" },
            options: { config },
        });
        // a source without bytes
        await lintSource({ source: { content, filePath: "/b", contentType: "text" }, options: { config } });
        const stats = secretLintProfiler.getStats();
        const statOf = (type: string, id?: string) => stats.find((stat) => stat.type === type && stat.id === id);
        const guardId = "00 [0-9A-Za-z]{8,}";
        // "00" is at 5 places of the content, and the guard is met at one of them
        assert.strictEqual(statOf("@core>keyword-guard", guardId)?.count, 10);
        assert.strictEqual(statOf("@core>keyword-guard-met", guardId)?.count, 2);
    });
    it("should scan the string only if a pattern with keywords may match, when a pattern has no keywords", async () => {
        const alwaysRule: SecretLintRuleCreator = {
            messages: {},
            meta: { id: "profile-always", recommended: false, type: "scanner", supportedContentTypes: ["text"] },
            patterns: [
                {
                    pattern: /[0-9]{8}/g,
                    report(match, context) {
                        context.report({ message: "always", range: match.range });
                    },
                },
            ],
        };
        const config = {
            rules: [
                { id: "profile-always", rule: alwaysRule },
                { id: "profile-pattern", rule: patternRule },
            ],
        };
        const lintBytes = async (content: string) => {
            // enabling the profiler again clears the records
            secretLintProfiler.setEnabled(false);
            secretLintProfiler.setEnabled(true);
            const result = await lintSource({
                source: {
                    content,
                    contentBytes: new TextEncoder().encode(content),
                    filePath: "/a",
                    contentType: "text",
                },
                options: { config },
            });
            const scanCount = secretLintProfiler.getStats().find((stat) => stat.type === "@core>keyword-scan")?.count;
            return { ranges: result.messages.map(({ range }) => range), scanCount };
        };
        // no keyword: only the bytes are scanned
        assert.deepStrictEqual(await lintBytes("あ\n 12345678"), { ranges: [[3, 11]], scanCount: 1 });
        // a keyword in a line that does not match
        assert.deepStrictEqual(await lintBytes("あ\n 12345678 SECRET_x"), { ranges: [[3, 11]], scanCount: 1 });
        // the pattern with the keyword matches: the string is scanned for the indexes
        assert.deepStrictEqual(await lintBytes("あ\n 12345678 SECRET_1"), {
            ranges: [
                [3, 11],
                [12, 20],
            ],
            scanCount: 2,
        });
    });
    it("should count the places of a guard only while the profiler is enabled, for the same config", async () => {
        const guardedRule: SecretLintRuleCreator = {
            messages: {},
            meta: { id: "profile-guard-toggle", recommended: false, type: "scanner", supportedContentTypes: ["text"] },
            patterns: [
                {
                    pattern: /00[a-z]{4}/g,
                    keywords: [{ keyword: "00", after: "[a-z]{4,}" }],
                    scope: "line",
                    report() {},
                },
            ],
        };
        const config = { rules: [{ id: "profile-guard-toggle", rule: guardedRule }] };
        const lintGuarded = () => {
            return lintSource({
                source: { content: "00abcd 00", filePath: "/a", contentType: "text" },
                options: { config },
            });
        };
        const foundCount = () => {
            const stat = secretLintProfiler.getStats().find((stat) => stat.type === "@core>keyword-guard");
            return stat?.count ?? 0;
        };
        // the plan and its matcher are created without the profiler
        secretLintProfiler.setEnabled(false);
        await lintGuarded();
        secretLintProfiler.setEnabled(true);
        await lintGuarded();
        assert.strictEqual(foundCount(), 2);
        // the places of a lint without the profiler are not added later
        secretLintProfiler.setEnabled(false);
        await lintGuarded();
        secretLintProfiler.setEnabled(true);
        assert.strictEqual(foundCount(), 0);
        await lintGuarded();
        assert.strictEqual(foundCount(), 2);
    });
    it("should record each of the lints that overlap", async () => {
        // the async rule keeps the two lints of the same file running at the same time
        await Promise.all([lint("SECRET_1", "/path/to/file"), lint("SECRET_1", "/path/to/file")]);
        const stats = secretLintProfiler.getStats();
        const statOf = (type: string, id?: string) => stats.find((stat) => stat.type === type && stat.id === id);
        assert.strictEqual(statOf("@core>lint", "/path/to/file")?.count, 2);
        const asyncStat = statOf("@core>rule-handler", "@secretlint/secretlint-rule-profile-async");
        assert.strictEqual(asyncStat?.count, 2);
        // each record has the time of its own call
        assert.ok((asyncStat?.maxDuration ?? 0) >= 4, `maxDuration: ${asyncStat?.maxDuration}`);
        assert.ok((asyncStat?.duration ?? 0) >= 8, `duration: ${asyncStat?.duration}`);
    });
});
