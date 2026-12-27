import assert from "node:assert";
import type { SecretLintProfilerStat } from "@secretlint/profiler";
import { createProfileReport, formatProfileReport } from "../src/profile-report.js";

const stat = (
    type: SecretLintProfilerStat["type"],
    id: string | undefined,
    count: number,
    duration: number,
    startTime?: number,
): SecretLintProfilerStat => {
    return { type, id, count, duration, maxDuration: duration, startTime };
};
const stats: SecretLintProfilerStat[] = [
    stat("@node>load-config", undefined, 1, 10),
    stat("secretlint>search-files", undefined, 1, 20),
    stat("@node>read-file", undefined, 2, 5),
    stat("@core>setup-rules", undefined, 1, 1),
    stat("@core>setup-rule", "@secretlint/secretlint-rule-preset-recommend", 1, 1),
    stat("@core>keyword-scan", undefined, 3, 30),
    stat("@core>line-check", undefined, 1, 2),
    stat("@core>pattern-line-test", "@secretlint/secretlint-rule-a#0 /a_[0-9]+/g", 4, 1.5),
    stat("@core>pattern", "@secretlint/secretlint-rule-a#0 /a_[0-9]+/g", 2, 0.5),
    stat("@core>pattern-match", "@secretlint/secretlint-rule-a#0 /a_[0-9]+/g", 1, 0),
    stat("@core>pattern", "@secretlint/secretlint-rule-b#1 /b #1 x/gu", 1, 8),
    stat("@core>rule-handler", "@secretlint/secretlint-rule-a", 1, 0.6),
    stat("@core>rule-handler", "@secretlint/secretlint-rule-b", 1, 8.1),
    stat("@core>rules", undefined, 2, 8.7),
    stat("@core>lint", "/cwd/a.txt", 1, 40),
    stat("@core>lint", "/cwd/b.txt", 1, 2.004),
    stat("@node>format", undefined, 1, 3),
    stat("@node>execute", undefined, 1, 60),
    stat("secretlint>cli", undefined, 1, 100),
];
// the values of the process
const processValues = { startup: 12.345, peakMemory: 100 * 1024 * 1024, cores: 1, cpuTime: 90 };
describe("profile-report", () => {
    it("should create the report from the totals of the profiler", () => {
        assert.deepStrictEqual(createProfileReport(stats, processValues), {
            total: 100,
            startup: 12.35,
            peakMemory: 104857600,
            files: 2,
            bytes: 0,
            cores: 1,
            cpuTime: 90,
            coreTime: [
                { stage: "startup", duration: 12.35, percent: 11, nsPerByte: null },
                { stage: "load-config", duration: 10, percent: 8.9, nsPerByte: null },
                { stage: "search-files", duration: 20, percent: 17.8, nsPerByte: null },
                { stage: "setup-rules", duration: 1, percent: 0.9, nsPerByte: null },
                { stage: "read-file", duration: 5, percent: 4.5, nsPerByte: null },
                { stage: "keyword-scan", duration: 30, percent: 26.7, nsPerByte: null },
                { stage: "line-check", duration: 2, percent: 1.8, nsPerByte: null },
                { stage: "rules", duration: 8.7, percent: 7.7, nsPerByte: null },
                { stage: "format", duration: 3, percent: 2.7, nsPerByte: null },
                { stage: "other", duration: 20.3, percent: 18.1, nsPerByte: null },
            ],
            threads: [
                {
                    thread: "main",
                    stages: [
                        { stage: "startup", duration: 12.35 },
                        { stage: "load-config", duration: 10 },
                        { stage: "search-files", duration: 20 },
                        { stage: "setup-rules", duration: 1 },
                        { stage: "read-file", duration: 5 },
                        { stage: "keyword-scan", duration: 30 },
                        { stage: "line-check", duration: 2 },
                        { stage: "rules", duration: 8.7 },
                        { stage: "format", duration: 3 },
                        { stage: "other", duration: 20.3 },
                    ],
                    timeline: [{ span: "startup", start: 0, end: 12.35 }],
                },
            ],
            phases: [
                { name: "secretlint>cli", depth: 0, duration: 100, percent: 100, count: 1 },
                { name: "@node>load-config", depth: 1, duration: 10, percent: 10, count: 1 },
                { name: "secretlint>search-files", depth: 1, duration: 20, percent: 20, count: 1 },
                { name: "@node>execute", depth: 1, duration: 60, percent: 60, count: 1 },
                { name: "@node>read-file", depth: 2, duration: 5, percent: 5, count: 2 },
                { name: "@core>lint", depth: 2, duration: 42, percent: 42, count: 2 },
                { name: "@core>setup-rules", depth: 3, duration: 1, percent: 1, count: 1 },
                { name: "@core>keyword-scan", depth: 3, duration: 30, percent: 30, count: 3 },
                { name: "@core>line-check", depth: 3, duration: 2, percent: 2, count: 1 },
                { name: "@core>rule-handler", depth: 3, duration: 8.7, percent: 8.7, count: 2 },
                { name: "@node>format", depth: 2, duration: 3, percent: 3, count: 1 },
            ],
            keywordScanThreads: [],
            rules: [
                { ruleId: "@secretlint/secretlint-rule-b", duration: 8.1, files: 1 },
                { ruleId: "@secretlint/secretlint-rule-a", duration: 0.6, files: 1 },
            ],
            patterns: [
                {
                    ruleId: "@secretlint/secretlint-rule-b",
                    index: 1,
                    pattern: "/b #1 x/gu",
                    duration: 8,
                    runDuration: 8,
                    runs: 1,
                    matches: 0,
                    lineTestDuration: 0,
                    lineTests: 0,
                },
                {
                    ruleId: "@secretlint/secretlint-rule-a",
                    index: 0,
                    pattern: "/a_[0-9]+/g",
                    duration: 2,
                    runDuration: 0.5,
                    runs: 2,
                    matches: 1,
                    lineTestDuration: 1.5,
                    lineTests: 4,
                },
            ],
            keywordGuards: [],
            slowestFiles: [
                { filePath: "/cwd/a.txt", duration: 40 },
                { filePath: "/cwd/b.txt", duration: 2 },
            ],
        });
    });
    it("should format the report as text", () => {
        const output = formatProfileReport(createProfileReport(stats, processValues), {
            cwd: "/cwd",
            pathSeparator: "/",
        });
        assert.strictEqual(
            output,
            `secretlint profile: 100.00ms, 2 files
startup: 12.35ms, peak memory: 100.0MB
cores: 1, CPU time: 90.00ms (80.1% of the core time)

Time(ms)     %  ns/byte  Core time (112.35ms x 1 core)           1 character = 2% (█ work, ░ wait)
   12.35  11.0        -  start the runtime and load the modules  ██████
   10.00   8.9        -  load the config                         ████
   20.00  17.8        -  search files                            █████████
    1.00   0.9        -  set up the rules
    5.00   4.5        -  read files                              ██
   30.00  26.7        -  scan for keywords                       █████████████
    2.00   1.8        -  check the lines with a keyword          █
    8.70   7.7        -  run the rules                           ████
    3.00   2.7        -  format the results                      █
   20.30  18.1        -  other work                              █████████

Timeline (1 character = 1.87ms)
main  SSSSSSS.....................................................
S startup, C load config, F search files, L lint, O format, s worker is starting, w wait for workers, . no work

Phase                      Time(ms)      %  Count
secretlint>cli               100.00  100.0      1
  @node>load-config           10.00   10.0      1
  secretlint>search-files     20.00   20.0      1
  @node>execute               60.00   60.0      1
    @node>read-file            5.00    5.0      2
    @core>lint                42.00   42.0      2
      @core>setup-rules        1.00    1.0      1
      @core>keyword-scan      30.00   30.0      3
      @core>line-check         2.00    2.0      1
      @core>rule-handler       8.70    8.7      2
    @node>format               3.00    3.0      1

Time(ms)  Files  Rule
    8.10      1  @secretlint/secretlint-rule-b
    0.60      1  @secretlint/secretlint-rule-a

Time(ms)  Run(ms)  Runs  Matches  LineTest(ms)  LineTests  Pattern
    8.00     8.00     1        0          0.00          0  @secretlint/secretlint-rule-b#1 /b #1 x/gu
    2.00     0.50     2        1          1.50          4  @secretlint/secretlint-rule-a#0 /a_[0-9]+/g

Time(ms)  File
   40.00  <cwd>/a.txt
    2.00  <cwd>/b.txt`,
        );
    });
    it("should show the top 10 of the rules, the patterns, and the files in text", () => {
        const manyStats: SecretLintProfilerStat[] = [stat("secretlint>cli", undefined, 1, 100)];
        for (let i = 0; i < 12; i++) {
            manyStats.push(stat("@core>rule-handler", `rule-${i}`, 1, i));
            manyStats.push(stat("@core>pattern", `rule-${i}#0 /${"x".repeat(100)}/g`, 1, i));
            manyStats.push(stat("@core>lint", `/cwd/${i}.txt`, 1, i));
        }
        const report = createProfileReport(manyStats, processValues);
        assert.strictEqual(report.rules.length, 12);
        assert.strictEqual(report.patterns.length, 12);
        assert.strictEqual(report.slowestFiles.length, 10);
        const output = formatProfileReport(report, { cwd: "/cwd", pathSeparator: "/" });
        assert.match(output, /Rule \(top 10 of 12\)/);
        assert.match(output, /Pattern \(top 10 of 12\)/);
        assert.match(output, /File \(top 10 of 12\)/);
        assert.ok(output.includes(`rule-11#0 /${"x".repeat(79)}...`));
        assert.ok(!output.includes("rule-1#0"));
    });
    it("should remove terminal control sequences and control characters from the text", () => {
        const report = createProfileReport(
            [
                stat("secretlint>cli", undefined, 1, 1),
                stat("@core>rule-handler", "rule-\u001b[31mred", 1, 1),
                stat("@core>pattern", "rule-\u001b[31mred#0 /a\u001b]0;title\u0007b/g", 1, 1),
                stat("@core>lint", "/cwd/\u001b[2Jclear\nline\ttab.txt", 1, 1),
            ],
            processValues,
        );
        const output = formatProfileReport(report, { cwd: "/cwd", pathSeparator: "/" });
        assert.doesNotMatch(output, /[\x00-\x09\x0b-\x1f\x7f-\x9f]/);
        assert.ok(output.includes("  rule-red\n"));
        assert.ok(output.includes("  rule-red#0 /ab/g\n"));
        assert.ok(output.endsWith("  <cwd>/clearlinetab.txt"));
        // JSON.stringify escapes them
        assert.doesNotMatch(JSON.stringify(report), /[\x00-\x1f\x7f-\x9f]/);
    });
    it("should replace cwd in the file paths that use another separator on Windows", () => {
        const report = createProfileReport(
            [
                stat("secretlint>cli", undefined, 1, 1),
                stat("@core>lint", "D:/a/secretlint/test/input.txt", 1, 2),
                stat("@core>lint", "D:\\a\\secretlint\\test\\literal.txt", 1, 1),
                stat("@core>lint", "D:/other/input.txt", 1, 0.5),
                // a sibling directory that starts with the name of cwd is not in cwd
                stat("@core>lint", "D:/a/secretlint-backup/input.txt", 1, 0),
            ],
            processValues,
        );
        const output = formatProfileReport(report, { cwd: "D:\\a\\secretlint", pathSeparator: "\\" });
        assert.ok(output.includes("  <cwd>/test/input.txt\n"));
        assert.ok(output.includes("  <cwd>\\test\\literal.txt\n"));
        assert.ok(output.includes("  D:/other/input.txt\n"));
        assert.ok(output.endsWith("  D:/a/secretlint-backup/input.txt"));
    });
    it("should not replace cwd in the file path of a sibling directory", () => {
        const report = createProfileReport(
            [
                stat("secretlint>cli", undefined, 1, 1),
                stat("@core>lint", "/cwd/a.txt", 1, 2),
                stat("@core>lint", "/cwd-backup/a.txt", 1, 1),
            ],
            processValues,
        );
        const output = formatProfileReport(report, { cwd: "/cwd/", pathSeparator: "/" });
        assert.ok(output.includes("  <cwd>/a.txt\n"));
        assert.ok(output.endsWith("  /cwd-backup/a.txt"));
    });
    it("should report the threads of the keyword scan and count the files that are not linted", () => {
        const report = createProfileReport(
            [
                stat("secretlint>cli", undefined, 1, 100),
                stat("@node>execute", undefined, 1, 80),
                stat("@node>files", undefined, 300, 0),
                stat("@node>keyword-scan-thread", "main", 120, 49.5),
                stat("@node>keyword-scan-thread", "worker 1", 180, 30),
                stat("@core>lint", "/cwd/a.txt", 1, 2),
            ],
            processValues,
        );
        assert.strictEqual(report.files, 300);
        assert.deepStrictEqual(report.keywordScanThreads, [
            { thread: "main", duration: 49.5, files: 120 },
            { thread: "worker 1", duration: 30, files: 180 },
        ]);
        assert.deepStrictEqual(
            report.phases.map((phase) => [phase.name, phase.depth]),
            [
                ["secretlint>cli", 0],
                ["@node>execute", 1],
                ["@core>lint", 2],
            ],
        );
        const output = formatProfileReport(report, { cwd: "/cwd", pathSeparator: "/" });
        assert.ok(output.startsWith("secretlint profile: 100.00ms, 300 files\n"));
        assert.ok(
            output.includes(
                ["Time(ms)  Files  Thread (2)", "   49.50    120  main", "   30.00    180  worker 1"].join("\n"),
            ),
        );
    });
    it("should divide the time of all cores into the work and the waits", () => {
        // 100ms with 3 cores: the main thread, a worker, and a core without a thread
        const report = createProfileReport(
            [
                stat("secretlint>search-files", undefined, 1, 20, 10),
                stat("@node>open-file", undefined, 5, 5),
                stat("@core>keyword-scan", undefined, 5, 25),
                stat("@node>wait-workers", "1", 1, 5, 70),
                stat("@node>wait-workers", "2", 1, 5, 85),
                // async rules overlap: only the time of all rules is used
                stat("@core>rule-handler", "rule-a", 1, 200),
                stat("@core>rules", undefined, 1, 15),
                stat("@node>bytes", undefined, 2_000_000, 0),
                stat("@node>thread-start", "worker 1", 1, 10, 40),
                stat("@node>keyword-scan-thread", "worker 1", 9, 35, 50),
                stat("@node>thread-stage", "worker 1>open-file", 9, 5),
                stat("@node>thread-stage", "worker 1>keyword-scan", 9, 20),
                stat("@node>thread-stage", "worker 1>wait", 1, 3),
                stat("@node>format", undefined, 1, 5, 90),
                stat("@node>execute", undefined, 1, 66, 30),
                stat("secretlint>cli", undefined, 1, 90, 10),
            ],
            { startup: 10, peakMemory: 1, cores: 3, cpuTime: 100 },
        );
        const durations = Object.fromEntries(report.coreTime.map(({ stage, duration }) => [stage, duration]));
        assert.deepStrictEqual(durations, {
            startup: 10,
            "search-files": 20,
            "open-file": 10,
            "keyword-scan": 45,
            format: 5,
            rules: 15,
            // 10 of the main thread and 7 of the worker
            other: 17,
            // 100 of the core without a thread, and 40 of the worker
            "wait:not-started": 140,
            "wait:starting": 10,
            "wait:main-thread": 3,
            "wait:workers": 10,
            "wait:ended": 15,
        });
        assert.strictEqual(
            Object.values(durations).reduce((total, duration) => total + duration, 0),
            300,
        );
        assert.deepStrictEqual(report.threads[0]?.timeline.at(-1), { span: "format", start: 90, end: 95 });
        const scan = report.coreTime.find(({ stage }) => stage === "keyword-scan");
        assert.deepStrictEqual(scan, { stage: "keyword-scan", duration: 45, percent: 15, nsPerByte: 22.5 });
        const output = formatProfileReport(report, { cwd: "/cwd", pathSeparator: "/" });
        assert.ok(
            output.includes(
                [
                    "Timeline (1 character = 1.67ms)",
                    "main      SSSSSSFFFFFFFFFFFFLLLLLLLLLLLLLLLLLLLLLLLLwwwLLLLLLwwwOOO...",
                    "worker 1  ........................ssssssLLLLLLLLLLLLLLLLLLLLL.........",
                ].join("\n"),
            ),
            output,
        );
    });
    it("should report the keywords with a guard, in the order of the places where they were found", () => {
        const report = createProfileReport(
            [
                stat("secretlint>cli", undefined, 1, 100),
                stat("@core>keyword-guard", "sk [0-9a-f]{32,}", 20, 0),
                stat("@core>keyword-guard-met", "sk [0-9a-f]{32,}", 0, 0),
                stat("@core>keyword-guard", "00 [0-9A-Z_a-z-]{40,}", 1200, 0),
                stat("@core>keyword-guard-met", "00 [0-9A-Z_a-z-]{40,}", 3, 0),
            ],
            processValues,
        );
        assert.deepStrictEqual(report.keywordGuards, [
            { keyword: "00 [0-9A-Z_a-z-]{40,}", found: 1200, met: 3 },
            { keyword: "sk [0-9a-f]{32,}", found: 20, met: 0 },
        ]);
        // the counts are not phases
        assert.deepStrictEqual(
            report.phases.map((phase) => phase.name),
            ["secretlint>cli"],
        );
        const output = formatProfileReport(report, { cwd: "/cwd", pathSeparator: "/" });
        assert.ok(
            output.endsWith(
                [
                    "Found  Met  Keyword with a guard",
                    " 1200    3  00 [0-9A-Z_a-z-]{40,}",
                    "   20    0  sk [0-9a-f]{32,}",
                ].join("\n"),
            ),
            output,
        );
    });
    it("should create an empty report if nothing is recorded", () => {
        const report = createProfileReport([], processValues);
        assert.deepStrictEqual(report, {
            total: 0,
            startup: 12.35,
            peakMemory: 104857600,
            files: 0,
            bytes: 0,
            cores: 1,
            cpuTime: 90,
            coreTime: [{ stage: "startup", duration: 12.35, percent: 100, nsPerByte: null }],
            threads: [
                {
                    thread: "main",
                    stages: [{ stage: "startup", duration: 12.35 }],
                    timeline: [{ span: "startup", start: 0, end: 12.35 }],
                },
            ],
            phases: [],
            keywordScanThreads: [],
            rules: [],
            patterns: [],
            keywordGuards: [],
            slowestFiles: [],
        });
        assert.match(
            formatProfileReport(report, { cwd: "/cwd", pathSeparator: "/" }),
            /^secretlint profile: 0\.00ms, 0 files\nstartup: 12\.35ms, peak memory: 100\.0MB\n[^]*\n\nPhase  Time\(ms\)  %  Count$/,
        );
    });
});
