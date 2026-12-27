#!/usr/bin/env node
// Measure how long Secretlint takes for a byte (ns/byte), in total and for each stage of the work.
// See "ns/byte" in README.md. It needs a build of the repository (`pnpm run build`).
//
// The time of a run depends on how many bytes the files have. The time for a byte does not,
// so the numbers of different directories and of different stages can be compared.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { isMainThread, parentPort, Worker, workerData } from "node:worker_threads";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
/**
 * Each stage does the work of the stages before it and its own work. The cost of a stage is the difference from
 * the stage before it. A clock around each step would be simpler, but reading the clock for each file and each step
 * takes as long as the small steps.
 */
const STAGES = [
    { name: "open", description: "open and close the file" },
    { name: "read", description: "read the bytes, and check if they are text" },
    { name: "keyword scan", description: "look for the keywords of all rules" },
    { name: "line check", description: "test the lines that have a keyword" },
];
/**
 * The number of the files that a thread takes at once. The threads of Secretlint take the same number
 */
const CLAIM_SIZE = 32;

const importModule = (root, modulePath) => import(pathToFileURL(path.join(root, "packages", modulePath)).href);

const median = (values) => {
    const sorted = [...values].sort((a, b) => a - b);
    const middle = sorted.length >> 1;
    return sorted.length % 2 === 1 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
};

/**
 * Create the function that does the work of a stage for a file. It uses the code of Secretlint
 */
const createStage = async ({ root, plan, stageIndex }) => {
    const { createKeywordScanner, hasUtf8BOM } = await importModule(root, "@secretlint/core/module/keyword-scan.js");
    const { getKeywordMatcher } = await importModule(root, "@secretlint/core/module/helper/keyword-matcher.js");
    const { createClaimedFileReader } = await importModule(root, "@secretlint/node/module/keyword-scan-files.js");
    if (stageIndex === 0) {
        return (filePath) => fs.closeSync(fs.openSync(filePath, "r"));
    }
    const scanner = createKeywordScanner(plan);
    // The scanner looks for the keywords with this matcher, and then checks the lines
    const matcher = getKeywordMatcher(plan.keywords, plan.guards);
    const scan = [
        () => {},
        (bytes, offset) => matcher.scan(bytes, offset === 0 && hasUtf8BOM(bytes) ? 3 : 0),
        (bytes, offset) => scanner.scan(bytes, { offset }),
    ][stageIndex - 1];
    const readFile = createClaimedFileReader({
        plan,
        getScanner: () => ({
            scansInParts: scanner.scansInParts,
            // The reader reads a large file again if a rule runs for it. The stages must read the same bytes,
            // so that their difference has no reading. So no rule runs for a file here
            scan: (bytes, { offset = 0 } = {}) => {
                scan(bytes, offset);
                return { runsRules: false };
            },
        }),
    });
    return (filePath) => {
        const content = readFile(filePath);
        if (typeof content !== "string") {
            scan(content, 0);
        }
    };
};

const runWorker = async () => {
    const { filePaths, threads, shared } = workerData;
    const runStage = await createStage(workerData);
    // [the next file, the number of the threads that are ready]
    const header = new Int32Array(shared);
    // The code is optimized before the clock starts
    filePaths.slice(0, 500).forEach(runStage);
    Atomics.add(header, 1, 1);
    Atomics.notify(header, 1);
    for (let ready = Atomics.load(header, 1); ready < threads; ready = Atomics.load(header, 1)) {
        Atomics.wait(header, 1, ready);
    }
    const start = performance.now();
    while (true) {
        const first = Atomics.add(header, 0, CLAIM_SIZE);
        if (first >= filePaths.length) {
            break;
        }
        const end = Math.min(first + CLAIM_SIZE, filePaths.length);
        for (let i = first; i < end; i++) {
            runStage(filePaths[i]);
        }
    }
    parentPort.postMessage(performance.now() - start);
};

/**
 * Run a stage for all files, and return the sum of the times that the threads worked, in milliseconds.
 * Each run has new threads: code that was optimized for another stage would change the time
 */
const measureStage = async (data) => {
    const shared = new SharedArrayBuffer(8);
    const workers = Array.from(
        { length: data.threads },
        () => new Worker(fileURLToPath(import.meta.url), { workerData: { ...data, shared } }),
    );
    try {
        const times = await Promise.all(
            workers.map(
                (worker) =>
                    new Promise((resolve, reject) => {
                        worker.once("message", resolve);
                        worker.once("error", reject);
                    }),
            ),
        );
        return times.reduce((total, time) => total + time, 0);
    } finally {
        await Promise.all(workers.map((worker) => worker.terminate()));
    }
};

/**
 * Run the command, and return its elapsed time and its CPU time in milliseconds.
 * Node.js can not tell the CPU time of a child process, so `time` of bash measures it
 */
const measureCommand = (command, args, cwd) => {
    // BUN_OPTIONS changes how the single-executable binary runs
    const { BUN_OPTIONS: _, ...env } = process.env;
    const result = spawnSync(
        "bash",
        ["-c", 'TIMEFORMAT="%R %U %S"; time "$@" > /dev/null 2>&1', "bash", ...command, ...args],
        {
            cwd,
            env: { ...env, LC_ALL: "C" },
            encoding: "utf8",
        },
    );
    // 1: the lint found a secret
    if (result.error || result.status > 1) {
        throw new Error(`${command.join(" ")} failed (exit status ${result.status})`, { cause: result.error });
    }
    const [elapsed, user, system] = result.stderr.trim().split(" ").map(Number);
    return { elapsed: elapsed * 1000, cpu: (user + system) * 1000 };
};

const parseOptions = () => {
    const { values, positionals } = parseArgs({
        options: {
            preset: { type: "string", default: "recommend" },
            threads: { type: "string", default: "1" },
            runs: { type: "string", default: "5" },
            root: { type: "string", default: REPO_ROOT },
            binary: { type: "string" },
            json: { type: "boolean", default: false },
            help: { type: "boolean", default: false },
        },
        allowPositionals: true,
    });
    if (values.help || positionals.length !== 1) {
        process.stdout.write(
            [
                "Usage: pnpm run bench:bytes <directory> [options]",
                "",
                "  --preset <name>   recommend or canary (default: recommend)",
                "  --threads <n>     threads that run the stages (default: 1)",
                "  --runs <n>        runs of each stage and of the command. The median is used (default: 5)",
                "  --root <dir>      a checkout of Secretlint that is built (default: this repository)",
                "  --binary <path>   run this single-executable binary as the command, instead of the npm package of --root.",
                "                    The stages always run on Node.js",
                "  --json            print JSON",
                "",
            ].join("\n"),
        );
        process.exit(values.help ? 0 : 2);
    }
    const toCount = (name) => {
        const count = Number(values[name]);
        if (!Number.isInteger(count) || count < 1) {
            throw new Error(`--${name} must be an integer of 1 or more: ${values[name]}`);
        }
        return count;
    };
    if (!["recommend", "canary"].includes(values.preset)) {
        throw new Error(`Unknown preset: ${values.preset}`);
    }
    const directory = path.resolve(positionals[0]);
    if (!fs.statSync(directory, { throwIfNoEntry: false })?.isDirectory()) {
        throw new Error(`Not a directory: ${directory}`);
    }
    return {
        directory,
        preset: values.preset,
        threads: toCount("threads"),
        runs: toCount("runs"),
        root: path.resolve(values.root),
        binary: values.binary === undefined ? undefined : path.resolve(values.binary),
        json: values.json,
    };
};

const measure = async ({ directory, preset, threads, runs, root, binary }) => {
    const { getKeywordScanPlan } = await importModule(root, "@secretlint/core/module/index.js");
    const { presetCanary, presetRecommend } = await importModule(root, "@secretlint/core/module/builtin/index.js");
    const { searchFiles } = await importModule(root, "secretlint/module/search.js");
    const id = `@secretlint/secretlint-rule-preset-${preset}`;
    const plan = getKeywordScanPlan({
        config: { rules: [{ id, rule: preset === "canary" ? presetCanary : presetRecommend }] },
        locale: "en",
        contentType: "text",
    });
    const { items } = await searchFiles(["**/*"], { cwd: directory });
    const filePaths = items.map((item) => path.resolve(directory, item));
    const bytes = filePaths.reduce((total, filePath) => total + fs.statSync(filePath).size, 0);

    const stageTimes = STAGES.map(() => []);
    const commandTimes = [];
    const configDir = fs.mkdtempSync(path.join(os.tmpdir(), "secretlint-bytes-"));
    try {
        const config = path.join(configDir, ".secretlintrc.json");
        fs.writeFileSync(config, JSON.stringify({ rules: [{ id }] }));
        const command = binary
            ? [binary]
            : [process.execPath, path.join(root, "packages/secretlint/bin/secretlint.js")];
        const args = ["**/*", "--secretlintrc", config];
        // The files are in the file cache of the system after the first run, which is not used
        measureCommand(command, args, directory);
        // One run of everything at a time, so that a slow moment of the machine does not hit only one stage
        for (let run = 0; run < runs; run++) {
            for (const stageIndex of STAGES.keys()) {
                stageTimes[stageIndex].push(await measureStage({ root, plan, stageIndex, filePaths, threads }));
            }
            commandTimes.push(measureCommand(command, args, directory));
        }
    } finally {
        fs.rmSync(configDir, { recursive: true, force: true });
    }

    const nsPerByte = (milliseconds) => (milliseconds * 1e6) / bytes;
    const totals = stageTimes.map((times) => median(times));
    const stages = STAGES.map((stage, index) => {
        const threadTime = totals[index] - (totals[index - 1] ?? 0);
        return { ...stage, nsPerByte: nsPerByte(threadTime), usPerFile: (threadTime * 1e3) / filePaths.length };
    });
    const elapsed = median(commandTimes.map((time) => time.elapsed));
    const cpu = median(commandTimes.map((time) => time.cpu));
    const cores = os.availableParallelism();
    return {
        directory,
        preset,
        files: filePaths.length,
        bytes,
        keywords: plan.keywords.length,
        threads,
        stages,
        command: {
            elapsed,
            cores,
            nsPerByte: nsPerByte(elapsed),
            cpuNsPerByte: nsPerByte(cpu),
            // The time that the cores wait for work, or for the disk
            idleNsPerByte: nsPerByte(Math.max(0, elapsed * cores - cpu)),
        },
    };
};

const toMarkdown = ({ directory, preset, files, bytes, keywords, threads, stages, command }) => {
    const number = (value, digits = 2) => value.toFixed(digits);
    const total = (key) => stages.reduce((sum, stage) => sum + stage[key], 0);
    return [
        `${path.basename(directory)}: ${files} files, ${number(bytes / 1e6, 1)} MB, preset ${preset} (${keywords} keywords)`,
        "",
        `| Stage (Node.js, threads: ${threads}) | ns/byte | µs/file | |`,
        "| --- | ---: | ---: | --- |",
        ...stages.map(
            (stage) =>
                `| ${stage.name} | ${number(stage.nsPerByte)} | ${number(stage.usPerFile)} | ${stage.description} |`,
        ),
        `| total | ${number(total("nsPerByte"))} | ${number(total("usPerFile"))} | |`,
        "",
        `| Command (${number(command.elapsed, 0)} ms, ${command.cores} cores) | ns/byte | |`,
        "| --- | ---: | --- |",
        `| elapsed | ${number(command.nsPerByte)} | the time that a user waits |`,
        `| CPU | ${number(command.cpuNsPerByte)} | the work of all threads |`,
        `| idle | ${number(command.idleNsPerByte)} | elapsed × cores − CPU: the cores that had no work |`,
    ].join("\n");
};

if (isMainThread) {
    try {
        const options = parseOptions();
        const result = await measure(options);
        process.stdout.write(`${options.json ? JSON.stringify(result, null, 2) : toMarkdown(result)}\n`);
    } catch (error) {
        process.stderr.write(`[bench:bytes] ${error.stack}\n`);
        process.exitCode = 2;
    }
} else {
    await runWorker();
}
