// Run the fuzz targets of this directory with Jazzer.js. See README.md in this directory.
//
//   node fuzz/run.mjs [--seconds <seconds for each target>] [target...]
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { parseArgs } from "node:util";

const TARGETS = ["glob-pattern", "gitignore"];
const fuzzDirectory = import.meta.dirname;
const packageDirectory = path.dirname(fuzzDirectory);

const { values, positionals } = parseArgs({
    options: { seconds: { type: "string", default: "30" } },
    allowPositionals: true,
});
const seconds = Number(values.seconds);
if (!Number.isInteger(seconds) || seconds <= 0)
    throw new Error(`--seconds is not a positive integer: ${values.seconds}`);
const targets = positionals.length > 0 ? positionals : TARGETS;
for (const target of targets) {
    if (!TARGETS.includes(target)) throw new Error(`Unknown target: ${target}. Targets: ${TARGETS.join(", ")}`);
}
if (!fs.existsSync(path.join(packageDirectory, "module/index.js"))) {
    throw new Error("The package is not built. Run `pnpm run build` first.");
}

const require = createRequire(import.meta.url);
const jazzerPackage = require.resolve("@jazzer.js/core/package.json");
const jazzer = path.join(path.dirname(jazzerPackage), require(jazzerPackage).bin.jazzer);

let hasFailed = false;
for (const target of targets) {
    // The inputs that reach new code are kept here between runs. The seeds are the inputs in the repository.
    const found = path.join(fuzzDirectory, ".corpus", target);
    const seeds = path.join(fuzzDirectory, "corpus", target);
    const artifacts = path.join(fuzzDirectory, "artifacts", target);
    fs.mkdirSync(found, { recursive: true });
    fs.mkdirSync(artifacts, { recursive: true });
    console.log(`\n== ${target}: ${seconds} seconds`);
    const result = spawnSync(
        process.execPath,
        [
            jazzer,
            path.join(fuzzDirectory, `${target}.fuzz.mjs`),
            found,
            seeds,
            "--sync",
            // Only the code of this package is measured
            "--includes",
            "walker/module/",
            // An input that takes longer is a failure: no input of this size may take seconds
            "--timeout",
            "5000",
            "--",
            `-max_total_time=${seconds}`,
            "-max_len=512",
            "-print_final_stats=1",
            `-artifact_prefix=${artifacts}${path.sep}`,
        ],
        { cwd: packageDirectory, stdio: ["ignore", "inherit", "pipe"], encoding: "utf8" },
    );
    // libFuzzer prints a line for each new input: keep the start, the end, and what a failure prints
    const lines = result.stderr.split("\n").filter((line) => !/^#\d+\s+(NEW|REDUCE|pulse|RELOAD)\b/.test(line));
    console.log(lines.join("\n"));
    if (result.status !== 0) {
        hasFailed = true;
        console.error(`\n${target}: failed. The input is in ${path.relative(packageDirectory, artifacts)}/`);
    }
}
process.exit(hasFailed ? 1 : 0);
