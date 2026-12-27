import path from "node:path";
import { stripVTControlCharacters } from "node:util";
import type { SecretLintProfilerStat, SecretLintProfilerStatType } from "@secretlint/profiler";

export type SecretLintProfileReportPhase = {
    /**
     * The type of the profiler: `{package}>{what it does}`
     */
    name: string;
    /**
     * The depth in the phases: a phase runs in the nearest phase above it with a smaller depth
     */
    depth: number;
    /**
     * The total time in milliseconds
     */
    duration: number;
    /**
     * The percentage of the time of the CLI
     */
    percent: number;
    /**
     * How many times it ran
     */
    count: number;
};
export type SecretLintProfileReportRule = {
    ruleId: string;
    /**
     * The total time of the rule in milliseconds: the patterns of the rule, or the handler of the rule
     */
    duration: number;
    /**
     * The number of the files that the rule ran for
     */
    files: number;
};
export type SecretLintProfileReportPattern = {
    ruleId: string;
    /**
     * The index of the pattern in `patterns` of the rule
     */
    index: number;
    /**
     * The regular expression of the pattern
     */
    pattern: string;
    /**
     * `runDuration` + `lineTestDuration` in milliseconds
     */
    duration: number;
    /**
     * The total time of running the pattern and reporting the matches
     */
    runDuration: number;
    /**
     * How many times the pattern ran: for the content of a file, or for a line
     */
    runs: number;
    /**
     * The number of the matches
     */
    matches: number;
    /**
     * The total time of testing the lines that have a keyword of the pattern, before the pattern runs
     */
    lineTestDuration: number;
    /**
     * The number of the tested lines
     */
    lineTests: number;
};
export type SecretLintProfileReportKeywordScanThread = {
    /**
     * "main" for the main thread, and "worker {number}" for a worker thread
     */
    thread: string;
    /**
     * The time of the thread in milliseconds. A worker reads files and scans them for keywords.
     * The main thread reads and lints files, and lints the files that the workers hand to it
     */
    duration: number;
    /**
     * The number of the files that the thread read
     */
    files: number;
};
export type SecretLintProfileReportKeywordGuard = {
    /**
     * The keyword and its guard, such as `00 [0-9A-Za-z_-]{40,}`
     */
    keyword: string;
    /**
     * The number of the places where the keyword was found
     */
    found: number;
    /**
     * The number of the places where the guard was met. The patterns of the keyword run only for these places.
     * A guard whose `met` is close to `found` drops few places
     */
    met: number;
};
export type SecretLintProfileReportFile = {
    filePath: string;
    /**
     * The time of the lint of the file in milliseconds. It does not include reading the file
     */
    duration: number;
};
/**
 * What a core does at a time. The stages of all cores add up to the core time: the time of the run x the cores.
 * The names do not depend on how the lint is implemented, so that the profiles of two builds can be compared.
 */
export type SecretLintProfileReportStageName =
    | "startup"
    | "load-config"
    | "search-files"
    | "setup-rules"
    | "open-file"
    | "read-file"
    | "keyword-scan"
    | "line-check"
    | "rules"
    | "format"
    | "other"
    | "wait:not-started"
    | "wait:starting"
    | "wait:files"
    | "wait:main-thread"
    | "wait:workers"
    | "wait:ended";
export type SecretLintProfileReportCoreTime = {
    stage: SecretLintProfileReportStageName;
    /**
     * The total time of all cores in milliseconds
     */
    duration: number;
    /**
     * The percentage of the core time
     */
    percent: number;
    /**
     * The time for a byte of the files in nanoseconds. null if no thread read a file
     */
    nsPerByte: number | null;
};
export type SecretLintProfileReportThread = {
    /**
     * "main" for the main thread, and "worker {number}" for a worker thread
     */
    thread: string;
    /**
     * The time of each stage in milliseconds. They add up to the time of the run, with the startup
     */
    stages: { stage: SecretLintProfileReportStageName; duration: number }[];
    /**
     * What the thread did in the order of the time. `start` and `end` are milliseconds from the start of the process.
     * The time between two spans is short work that has no name
     */
    timeline: { span: SecretLintProfileReportSpanName; start: number; end: number }[];
};
export type SecretLintProfileReportSpanName =
    | "startup"
    | "load-config"
    | "search-files"
    | "lint"
    | "format"
    | "wait:starting"
    | "wait:workers";
/**
 * The summary of a run for `--profile`.
 * It is small for any number of files, so that a human or an AI agent can read all of it.
 */
export type SecretLintProfileReport = {
    /**
     * The time of the CLI in milliseconds
     */
    total: number;
    /**
     * The time from the start of the process to the start of the CLI in milliseconds:
     * the runtime starts and loads the modules. It is not in `total`
     */
    startup: number;
    /**
     * The peak of the memory of the process in bytes (resident set size). It includes the worker threads
     */
    peakMemory: number;
    /**
     * The number of the linted files
     */
    files: number;
    /**
     * The number of the bytes of the files that the threads read
     */
    bytes: number;
    /**
     * The number of the cores that the process can use
     */
    cores: number;
    /**
     * The CPU time of the process in milliseconds, with all threads. The operating system measures it.
     * It includes the threads of the runtime, such as the threads of the garbage collector
     */
    cpuTime: number;
    /**
     * Where the time of all cores went. They add up to `(startup + total) * cores`
     */
    coreTime: SecretLintProfileReportCoreTime[];
    /**
     * The main thread and the worker threads
     */
    threads: SecretLintProfileReportThread[];
    phases: SecretLintProfileReportPhase[];
    /**
     * The threads that read the files, if worker threads read files and scanned them for keywords.
     * It is empty if no worker thread started.
     */
    keywordScanThreads: SecretLintProfileReportKeywordScanThread[];
    /**
     * All rules that ran, in the order of the time
     */
    rules: SecretLintProfileReportRule[];
    /**
     * All patterns that ran, in the order of the time
     */
    patterns: SecretLintProfileReportPattern[];
    /**
     * The keywords with a guard that were found, in the order of the number of the places
     */
    keywordGuards: SecretLintProfileReportKeywordGuard[];
    /**
     * The files that took the longest time to lint
     */
    slowestFiles: SecretLintProfileReportFile[];
};

/**
 * The phases in the order of the report, with the depth.
 * A type that is not here is not a phase: it is reported as a rule, a pattern, or a file.
 */
const PHASES: readonly (readonly [type: SecretLintProfilerStatType, depth: number])[] = [
    ["secretlint>cli", 0],
    ["@node>load-config", 1],
    ["@config-loader>load-config-file", 2],
    ["@config-loader>load-packages", 2],
    ["secretlint>search-files", 1],
    ["@node>execute", 1],
    ["@node>open-file", 2],
    ["@node>read-file", 2],
    ["@core>lint", 2],
    ["@core>setup-rules", 3],
    ["@core>keyword-scan", 3],
    ["@core>line-check", 3],
    ["@core>rule-handler", 3],
    ["@node>wait-workers", 2],
    ["@node>format", 2],
];
const SLOWEST_FILES_COUNT = 10;
const round = (ms: number): number => Math.round((ms + Number.EPSILON) * 100) / 100;
const byDuration = <T extends { duration: number }>(a: T, b: T): number => b.duration - a.duration;

/**
 * What the profiler does not record: the values of the process
 */
export type SecretLintProfileReportProcess = Pick<
    SecretLintProfileReport,
    "startup" | "peakMemory" | "cores" | "cpuTime"
>;

/**
 * The stages of the main thread, and the type of the profiler that has the time
 */
const MAIN_THREAD_STAGES: readonly (readonly [SecretLintProfileReportStageName, SecretLintProfilerStatType])[] = [
    ["load-config", "@node>load-config"],
    ["search-files", "secretlint>search-files"],
    ["setup-rules", "@core>setup-rules"],
    ["open-file", "@node>open-file"],
    ["read-file", "@node>read-file"],
    ["keyword-scan", "@core>keyword-scan"],
    ["line-check", "@core>line-check"],
    ["rules", "@core>rules"],
    ["format", "@node>format"],
    ["wait:workers", "@node>wait-workers"],
];
/**
 * The stages of a worker thread, and the stage in the id of "@node>thread-stage"
 */
const WORKER_THREAD_STAGES: readonly (readonly [SecretLintProfileReportStageName, string])[] = [
    ["open-file", "open-file"],
    ["read-file", "read-file"],
    ["keyword-scan", "keyword-scan"],
    ["line-check", "line-check"],
    ["wait:files", "wait-file"],
    ["wait:main-thread", "wait"],
];
/**
 * The stages in the order of the report: the work in the order of a run, and then what a core waits for
 */
const STAGES: readonly (readonly [stage: SecretLintProfileReportStageName, title: string])[] = [
    ["startup", "start the runtime and load the modules"],
    ["load-config", "load the config"],
    ["search-files", "search files"],
    ["setup-rules", "set up the rules"],
    ["open-file", "open files"],
    ["read-file", "read files"],
    ["keyword-scan", "scan for keywords"],
    ["line-check", "check the lines with a keyword"],
    ["rules", "run the rules"],
    ["format", "format the results"],
    ["other", "other work"],
    ["wait:not-started", "wait: no worker is started"],
    ["wait:starting", "wait: a worker is starting"],
    ["wait:files", "wait: a worker waits for the search of the files"],
    ["wait:main-thread", "wait: a worker waits for the main thread"],
    ["wait:workers", "wait: the main thread waits for workers"],
    ["wait:ended", "wait: a worker has no files left"],
];
const STAGE_TITLES = new Map(STAGES);
/**
 * Create the times of the threads from the totals of the profiler.
 * The time of a thread that has no stage is "other", so the stages of a thread add up to `elapsed`
 */
const createThreads = (stats: readonly SecretLintProfilerStat[], startup: number): SecretLintProfileReportThread[] => {
    const durationOf = (type: SecretLintProfilerStatType, id?: string): number => {
        return stats
            .filter((stat) => stat.type === type && (id === undefined || stat.id === id))
            .reduce((total, stat) => total + stat.duration, 0);
    };
    const spanOf = (
        span: SecretLintProfileReportSpanName,
        type: SecretLintProfilerStatType,
        id?: string,
    ): SecretLintProfileReportThread["timeline"] => {
        return stats
            .filter((stat) => stat.type === type && (id === undefined || stat.id === id))
            .flatMap(({ startTime, duration }) => {
                return startTime === undefined ? [] : [{ span, start: startTime, end: startTime + duration }];
            });
    };
    const elapsed = startup + durationOf("secretlint>cli");
    const createThread = (
        thread: string,
        stages: SecretLintProfileReportThread["stages"],
        timeline: SecretLintProfileReportThread["timeline"],
    ): SecretLintProfileReportThread => {
        const known = stages.reduce((total, { duration }) => total + duration, 0);
        return {
            thread,
            stages: [...stages, { stage: "other" as const, duration: Math.max(0, elapsed - known) }]
                .filter(({ duration }) => duration > 0)
                .map(({ stage, duration }) => ({ stage, duration: round(duration) })),
            timeline: timeline.map(({ span, start, end }) => ({ span, start: round(start), end: round(end) })),
        };
    };
    // The lint is the time of "@node>execute" that is not a wait or the format
    const [execute] = spanOf("lint", "@node>execute");
    const executeSpans: SecretLintProfileReportThread["timeline"] = [];
    let lintStart = execute?.start ?? 0;
    for (const span of [...spanOf("wait:workers", "@node>wait-workers"), ...spanOf("format", "@node>format")]) {
        if (span.start > lintStart) {
            executeSpans.push({ span: "lint", start: lintStart, end: span.start });
        }
        executeSpans.push(span);
        lintStart = span.end;
    }
    // The time after the format is only the decision of the exit status
    if (execute && execute.end > lintStart && executeSpans.at(-1)?.span !== "format") {
        executeSpans.push({ span: "lint", start: lintStart, end: execute.end });
    }
    const main = createThread(
        "main",
        [
            { stage: "startup", duration: startup },
            ...MAIN_THREAD_STAGES.map(([stage, type]) => ({ stage, duration: durationOf(type) })),
        ],
        [
            { span: "startup" as const, start: 0, end: startup },
            ...spanOf("load-config", "@node>load-config"),
            ...spanOf("search-files", "secretlint>search-files"),
            ...executeSpans,
        ],
    );
    const workers = stats
        .filter((stat) => stat.type === "@node>thread-start")
        .sort((a, b) => (a.startTime ?? 0) - (b.startTime ?? 0))
        .map(({ id = "", startTime = 0, duration }) => {
            const lint = spanOf("lint", "@node>keyword-scan-thread", id);
            const end = lint[0]?.end ?? startTime + duration;
            return createThread(
                id,
                [
                    { stage: "wait:not-started", duration: startTime },
                    { stage: "wait:starting", duration },
                    ...WORKER_THREAD_STAGES.map(([stage, name]) => {
                        return { stage, duration: durationOf("@node>thread-stage", `${id}>${name}`) };
                    }),
                    { stage: "wait:ended", duration: Math.max(0, elapsed - end) },
                ],
                [...spanOf("wait:starting", "@node>thread-start", id), ...lint],
            );
        });
    return [main, ...workers];
};
const createCoreTime = ({
    threads,
    elapsed,
    cores,
    bytes,
}: {
    threads: readonly SecretLintProfileReportThread[];
    elapsed: number;
    cores: number;
    bytes: number;
}): SecretLintProfileReportCoreTime[] => {
    const totals = new Map<SecretLintProfileReportStageName, number>();
    const add = (stage: SecretLintProfileReportStageName, duration: number) => {
        totals.set(stage, (totals.get(stage) ?? 0) + duration);
    };
    for (const { stage, duration } of threads.flatMap((thread) => thread.stages)) {
        add(stage, duration);
    }
    // A core without a thread waits for the whole run
    add("wait:not-started", Math.max(0, cores - threads.length) * elapsed);
    const coreTime = elapsed * Math.max(cores, threads.length);
    return STAGES.flatMap(([stage]) => {
        const duration = totals.get(stage) ?? 0;
        if (duration === 0) {
            return [];
        }
        return [
            {
                stage,
                duration: round(duration),
                percent: coreTime > 0 ? Math.round((duration / coreTime) * 1000) / 10 : 0,
                nsPerByte: bytes > 0 ? round((duration * 1e6) / bytes) : null,
            },
        ];
    });
};

/**
 * Create the report from the totals of the profiler and the values of the process
 */
export const createProfileReport = (
    stats: readonly SecretLintProfilerStat[],
    process: SecretLintProfileReportProcess,
): SecretLintProfileReport => {
    const statsOfType = (type: SecretLintProfilerStatType): SecretLintProfilerStat[] => {
        return stats.filter((stat) => stat.type === type);
    };
    const totalOf = (type: SecretLintProfilerStatType): { duration: number; count: number } => {
        return statsOfType(type).reduce(
            (total, stat) => ({ duration: total.duration + stat.duration, count: total.count + stat.count }),
            { duration: 0, count: 0 },
        );
    };
    const total = totalOf("secretlint>cli").duration;
    const phases = PHASES.flatMap(([type, depth]): SecretLintProfileReportPhase[] => {
        const { duration, count } = totalOf(type);
        if (count === 0) {
            return [];
        }
        return [
            {
                name: type,
                depth,
                duration: round(duration),
                percent: total > 0 ? Math.round((duration / total) * 1000) / 10 : 0,
                count,
            },
        ];
    });
    const rules = statsOfType("@core>rule-handler")
        .map((stat): SecretLintProfileReportRule => {
            return { ruleId: stat.id ?? "", duration: round(stat.duration), files: stat.count };
        })
        .sort(byDuration);
    const patterns = new Map<string, SecretLintProfileReportPattern>();
    const patternOf = (id: string): SecretLintProfileReportPattern => {
        const existing = patterns.get(id);
        if (existing) {
            return existing;
        }
        // The id of a pattern is `{rule id}#{index} {pattern}`
        const matched = /^(.*?)#(\d+) (.*)$/s.exec(id);
        const pattern: SecretLintProfileReportPattern = {
            ruleId: matched?.[1] ?? id,
            index: Number(matched?.[2] ?? 0),
            pattern: matched?.[3] ?? "",
            duration: 0,
            runDuration: 0,
            runs: 0,
            matches: 0,
            lineTestDuration: 0,
            lineTests: 0,
        };
        patterns.set(id, pattern);
        return pattern;
    };
    for (const stat of stats) {
        if (stat.id === undefined) {
            continue;
        }
        if (stat.type === "@core>pattern") {
            const pattern = patternOf(stat.id);
            pattern.runDuration = stat.duration;
            pattern.runs = stat.count;
        } else if (stat.type === "@core>pattern-match") {
            patternOf(stat.id).matches = stat.count;
        } else if (stat.type === "@core>pattern-line-test") {
            const pattern = patternOf(stat.id);
            pattern.lineTestDuration = stat.duration;
            pattern.lineTests = stat.count;
        }
    }
    const sortedPatterns = [...patterns.values()]
        .map((pattern) => {
            return {
                ...pattern,
                duration: round(pattern.runDuration + pattern.lineTestDuration),
                runDuration: round(pattern.runDuration),
                lineTestDuration: round(pattern.lineTestDuration),
            };
        })
        .sort(byDuration);
    const files = statsOfType("@core>lint");
    const slowestFiles = files
        .map((stat): SecretLintProfileReportFile => ({ filePath: stat.id ?? "", duration: round(stat.duration) }))
        .sort(byDuration)
        .slice(0, SLOWEST_FILES_COUNT);
    const keywordScanThreads = statsOfType("@node>keyword-scan-thread").map(
        (stat): SecretLintProfileReportKeywordScanThread => {
            return { thread: stat.id ?? "", duration: round(stat.duration), files: stat.count };
        },
    );
    const metOfGuard = new Map(statsOfType("@core>keyword-guard-met").map((stat) => [stat.id, stat.count]));
    const keywordGuards = statsOfType("@core>keyword-guard")
        .map((stat): SecretLintProfileReportKeywordGuard => {
            return { keyword: stat.id ?? "", found: stat.count, met: metOfGuard.get(stat.id) ?? 0 };
        })
        .sort((a, b) => b.found - a.found || a.keyword.localeCompare(b.keyword));
    // A worker does not hand a file that no rule runs for, so count the files of the run
    const fileCount = totalOf("@node>files").count;
    const bytes = totalOf("@node>bytes").count;
    const threads = createThreads(stats, process.startup);
    return {
        total: round(total),
        startup: round(process.startup),
        peakMemory: process.peakMemory,
        files: fileCount > 0 ? fileCount : files.length,
        bytes,
        cores: process.cores,
        cpuTime: round(process.cpuTime),
        coreTime: createCoreTime({ threads, elapsed: process.startup + total, cores: process.cores, bytes }),
        threads,
        phases,
        keywordScanThreads,
        rules,
        patterns: sortedPatterns,
        keywordGuards,
        slowestFiles,
    };
};

const TOP_COUNT = 10;
const MAX_PATTERN_LENGTH = 80;
type Column = { title: string; align: "left" | "right" };
/**
 * Remove terminal control sequences and control characters from a cell.
 * A file path and a pattern can have any character: for example, a file named with ESC sequences.
 * Printing them as-is lets the input rewrite the terminal output. A line break and a tab also break the table.
 */
const sanitizeCell = (text: string): string => {
    return stripVTControlCharacters(text).replace(/[\x00-\x1f\x7f-\x9f]/g, "");
};
const formatTable = (columns: readonly Column[], unsafeRows: readonly (readonly string[])[]): string[] => {
    const rows = unsafeRows.map((row) => row.map(sanitizeCell));
    const widths = columns.map((column, index) => {
        return Math.max(column.title.length, ...rows.map((row) => (row[index] as string).length));
    });
    const formatRow = (cells: readonly string[]): string => {
        return cells
            .map((cell, index) => {
                const width = widths[index] as number;
                const isLast = index === cells.length - 1;
                if ((columns[index] as Column).align === "right") {
                    return cell.padStart(width);
                }
                // do not pad the last column
                return isLast ? cell : cell.padEnd(width);
            })
            .join("  ");
    };
    return [formatRow(columns.map((column) => column.title)), ...rows.map(formatRow)];
};
/**
 * Replace `cwd` at the start of the file path with "<cwd>".
 * On Windows, the file path of a searched file uses "/" and `cwd` uses "\\", so compare them with "/".
 */
const replaceCwd = (filePath: string, cwd: string, separator: string): string => {
    const normalize = (text: string) => (separator === "\\" ? text.replaceAll("\\", "/") : text);
    // without the separator at the end, so that the next character of the file path is checked
    const normalizedCwd = normalize(cwd).replace(/\/+$/, "");
    const normalizedFilePath = normalize(filePath);
    if (normalizedCwd.length === 0 || !normalizedFilePath.startsWith(normalizedCwd)) {
        return filePath;
    }
    // "/cwd-backup/file" is not in "/cwd"
    const rest = filePath.slice(normalizedCwd.length);
    const isInCwd = rest.length === 0 || normalize(rest).startsWith("/");
    return isInCwd ? `<cwd>${rest}` : filePath;
};
const ms = (duration: number): string => duration.toFixed(2);
/**
 * A bar for the percentage of a stage: "█" is work and "░" is a wait.
 * A character is always 2%, so that the bars of two runs can be compared.
 */
const PERCENT_OF_BAR_CHARACTER = 2;
const formatBar = (stage: string, percent: number): string => {
    return (stage.startsWith("wait:") ? "░" : "█").repeat(Math.round(percent / PERCENT_OF_BAR_CHARACTER));
};
const TIMELINE_WIDTH = 60;
const SPAN_CHARACTERS: Record<SecretLintProfileReportSpanName, string> = {
    startup: "S",
    "load-config": "C",
    "search-files": "F",
    lint: "L",
    format: "O",
    "wait:starting": "s",
    "wait:workers": "w",
};
/**
 * A line for each thread. A character is what the thread does in the middle of the time of the character
 */
const formatTimeline = (threads: readonly SecretLintProfileReportThread[], elapsed: number): string[] => {
    const unit = elapsed / TIMELINE_WIDTH;
    const nameWidth = Math.max(...threads.map(({ thread }) => thread.length));
    return [
        `Timeline (1 character = ${ms(unit)}ms)`,
        ...threads.map(({ thread, timeline }) => {
            const characters = Array.from({ length: TIMELINE_WIDTH }, (_, index) => {
                const time = (index + 0.5) * unit;
                const span = timeline.find(({ start, end }) => start <= time && time < end);
                return span ? SPAN_CHARACTERS[span.span] : ".";
            });
            return `${thread.padEnd(nameWidth)}  ${characters.join("")}`;
        }),
        "S startup, C load config, F search files, L lint, O format, s worker is starting, w wait for workers, . no work",
    ];
};
const topTitle = (title: string, shown: number, all: number): string => {
    return all > shown ? `${title} (top ${shown} of ${all})` : title;
};

/**
 * Format the report as text.
 * It shows the top of the rules, the patterns, and the files. `--format json` outputs all of them.
 */
export const formatProfileReport = (
    report: SecretLintProfileReport,
    options: {
        cwd: string;
        /**
         * The separator of the file paths of the platform. Default: `path.sep`
         */
        pathSeparator?: string;
    },
): string => {
    const pathSeparator = options.pathSeparator ?? path.sep;
    const lines: string[] = [];
    lines.push(`secretlint profile: ${ms(report.total)}ms, ${report.files} files`);
    lines.push(`startup: ${ms(report.startup)}ms, peak memory: ${(report.peakMemory / 1024 / 1024).toFixed(1)}MB`);
    const elapsed = report.startup + report.total;
    if (elapsed > 0) {
        const coreTime = elapsed * report.cores;
        lines.push(
            `cores: ${report.cores}, CPU time: ${ms(report.cpuTime)}ms (${((report.cpuTime / coreTime) * 100).toFixed(1)}% of the core time)`,
        );
        lines.push("");
        lines.push(
            ...formatTable(
                [
                    { title: "Time(ms)", align: "right" },
                    { title: "%", align: "right" },
                    { title: "ns/byte", align: "right" },
                    {
                        title: `Core time (${ms(elapsed)}ms x ${report.cores} ${report.cores === 1 ? "core" : "cores"})`,
                        align: "left",
                    },
                    { title: `1 character = ${PERCENT_OF_BAR_CHARACTER}% (█ work, ░ wait)`, align: "left" },
                ],
                report.coreTime.map(({ stage, duration, percent, nsPerByte }) => [
                    ms(duration),
                    percent.toFixed(1),
                    nsPerByte === null ? "-" : nsPerByte.toFixed(2),
                    STAGE_TITLES.get(stage) ?? stage,
                    formatBar(stage, percent),
                ]),
                // a stage that is too short for a bar has only the padding of its title
            ).map((line) => line.trimEnd()),
        );
        lines.push("");
        lines.push(...formatTimeline(report.threads, elapsed));
    }
    lines.push("");
    lines.push(
        ...formatTable(
            [
                { title: "Phase", align: "left" },
                { title: "Time(ms)", align: "right" },
                { title: "%", align: "right" },
                { title: "Count", align: "right" },
            ],
            report.phases.map((phase) => [
                `${"  ".repeat(phase.depth)}${phase.name}`,
                ms(phase.duration),
                phase.percent.toFixed(1),
                String(phase.count),
            ]),
        ),
    );
    if (report.keywordScanThreads.length > 0) {
        lines.push("");
        lines.push(
            ...formatTable(
                [
                    { title: "Time(ms)", align: "right" },
                    { title: "Files", align: "right" },
                    { title: `Thread (${report.keywordScanThreads.length})`, align: "left" },
                ],
                report.keywordScanThreads.map((thread) => [ms(thread.duration), String(thread.files), thread.thread]),
            ),
        );
    }
    const rules = report.rules.slice(0, TOP_COUNT);
    if (rules.length > 0) {
        lines.push("");
        lines.push(
            ...formatTable(
                [
                    { title: "Time(ms)", align: "right" },
                    { title: "Files", align: "right" },
                    { title: topTitle("Rule", rules.length, report.rules.length), align: "left" },
                ],
                rules.map((rule) => [ms(rule.duration), String(rule.files), rule.ruleId]),
            ),
        );
    }
    const patterns = report.patterns.slice(0, TOP_COUNT);
    if (patterns.length > 0) {
        lines.push("");
        lines.push(
            ...formatTable(
                [
                    { title: "Time(ms)", align: "right" },
                    { title: "Run(ms)", align: "right" },
                    { title: "Runs", align: "right" },
                    { title: "Matches", align: "right" },
                    { title: "LineTest(ms)", align: "right" },
                    { title: "LineTests", align: "right" },
                    { title: topTitle("Pattern", patterns.length, report.patterns.length), align: "left" },
                ],
                patterns.map((pattern) => {
                    const source =
                        pattern.pattern.length > MAX_PATTERN_LENGTH
                            ? `${pattern.pattern.slice(0, MAX_PATTERN_LENGTH)}...`
                            : pattern.pattern;
                    return [
                        ms(pattern.duration),
                        ms(pattern.runDuration),
                        String(pattern.runs),
                        String(pattern.matches),
                        ms(pattern.lineTestDuration),
                        String(pattern.lineTests),
                        `${pattern.ruleId}#${pattern.index} ${source}`,
                    ];
                }),
            ),
        );
    }
    const keywordGuards = report.keywordGuards.slice(0, TOP_COUNT);
    if (keywordGuards.length > 0) {
        lines.push("");
        lines.push(
            ...formatTable(
                [
                    { title: "Found", align: "right" },
                    { title: "Met", align: "right" },
                    {
                        title: topTitle("Keyword with a guard", keywordGuards.length, report.keywordGuards.length),
                        align: "left",
                    },
                ],
                keywordGuards.map((guard) => [String(guard.found), String(guard.met), guard.keyword]),
            ),
        );
    }
    if (report.slowestFiles.length > 0) {
        lines.push("");
        lines.push(
            ...formatTable(
                [
                    { title: "Time(ms)", align: "right" },
                    { title: topTitle("File", report.slowestFiles.length, report.files), align: "left" },
                ],
                report.slowestFiles.map((file) => [
                    ms(file.duration),
                    replaceCwd(file.filePath, options.cwd, pathSeparator),
                ]),
            ),
        );
    }
    return lines.join("\n");
};
