import os from "node:os";
import { parseArgs } from "node:util";
import { runSecretLint, type SecretLintOptions } from "./index.js";
import { runConfigCreator } from "./create-secretlintrc.js";
import { secretLintProfiler } from "@secretlint/profiler";
import { createProfileReport, formatProfileReport } from "./profile-report.js";
import { getFormatterList } from "@secretlint/formatter";
import { getPackageJson } from "@secretlint/resolver";
import debug0 from "debug";
import { text } from "node:stream/consumers";

const debug = debug0("secretlint");

const helpMessage = `
Usage
  $ secretlint [file|glob*]

Note
  Glob patterns have the syntax of path.matchesGlob() of Node.js,
  and * and ** match dotfiles too: * ? ** [abc] {a,b} {1..3} @(a|b) !(a|b)
  https://github.com/secretlint/secretlint#glob-patterns

Options
  --init             setup config file. Create .secretlintrc.json file from your package.json
  --format           [String] formatter name. Default: "stylish". Available Formatter: ${getFormatterList()
      .map((item) => item.name)
      .join(", ")}
  --output           [path:String] output file path that is written of reported result.
  --secretlintrc     [path:String] path to the config file. Default: .secretlintrc.* from the current directory up to the root, or the recommended rules
  --secretlintignore [path:String] path to an extra ignore file, relative to cwd. .secretlintignore in each directory is always read
  --stdinFileName    [String] filename to process STDIN content. Some rules depend on filename to check content.
  --no-color         disable ANSI-color of output.
  --no-terminalLink  disable terminalLink of output.
  --no-maskSecrets   disable masking of secret values; secrets are masked by default.
  --no-glob          disable glob pattern interpretation; treat all inputs as literal file paths.
  --no-gitignore     disable .gitignore cascade respect; .gitignore files are
                     respected by default (since v13).

Options for Developer
  --profile          Print the performance profile instead of the lint results. --format json prints it as JSON.
  --secretlintrcJSON [String] a JSON string of .secretlintrc. use JSON string instead of rc file.

Experimental Options
  --locale            [String] locale tag for translating message. Default: en

Examples
  # Scan a single file
  $ secretlint ./README.md

  # Scan all files (wrap glob in double quotes to avoid shell expansion)
  $ secretlint "**/*"
  $ secretlint "source/**/*.ini"

  # Treat inputs as literal paths (for SvelteKit (group) / Next.js [param] etc.)
  $ secretlint --no-glob "src/(auth)/login.ts"

  # Lint STDIN content (filename hint affects which rules apply)
  $ echo "SECRET" | secretlint --stdinFileName=secret.txt

  # Use a custom config file
  $ secretlint "**/*" --secretlintrc=.secretlintrc.custom.json

  # Scan files ignored by .gitignore (e.g. to verify build artifacts)
  $ secretlint --no-gitignore "dist/**/*"

  # Mask secrets in a file in-place
  $ secretlint .zsh_history --format=mask-result --output=.zsh_history

  # Output JSON for programmatic parsing
  $ secretlint "**/*" --format=json --output=secretlint-report.json

  # Output GitHub Actions annotations in CI
  $ secretlint "**/*" --format=github
  
Exit Status
  Secretlint exits with the following values:

  - 0: 
    - Linting succeeded, no errors found. 
    - Found only "warning" or "info" severity messages.
    - Found lint error but --output is specified.
  - 1: 
    - Linting failed, errors found.
  - 2: 
    - Unexpected error occurred, fatal error.
`;
const OPTION_TYPE_STRING = "string" as const;
const OPTION_TYPE_BOOLEAN = "boolean" as const;
const options = {
    init: {
        type: OPTION_TYPE_BOOLEAN,
    },
    format: {
        type: OPTION_TYPE_STRING,
        default: "stylish",
    },
    output: {
        type: OPTION_TYPE_STRING,
    },
    secretlintrc: {
        type: OPTION_TYPE_STRING,
    },
    secretlintignore: {
        type: OPTION_TYPE_STRING,
    },
    stdinFileName: {
        type: OPTION_TYPE_STRING,
    },
    /**
     * CLI enable ANSI-color of output by default
     */
    color: {
        type: OPTION_TYPE_BOOLEAN,
        default: true,
    },
    /**
     * CLI enable terminalLink by default.
     * Some formatter will output that includes clickable link
     * https://gist.github.com/egmontkob/eb114294efbcd5adb1944c9f3cb5feda
     */
    terminalLink: {
        type: OPTION_TYPE_BOOLEAN,
        default: true,
    },
    /**
     * enable maskSecrets by default since secretlint v10+.
     * If you want to disable masking of secret values, use --no-maskSecrets option.
     */
    maskSecrets: {
        type: OPTION_TYPE_BOOLEAN,
        default: true,
    },
    /**
     * CLI enables glob pattern matching by default.
     * If you want to disable glob pattern interpretation (treat all inputs as literal file paths),
     * use --no-glob option.
     * This is useful when file paths contain glob special characters
     * like SvelteKit/Next.js's (group) and [param] routing patterns.
     * https://github.com/secretlint/secretlint/issues/1057
     */
    glob: {
        type: OPTION_TYPE_BOOLEAN,
        default: true,
    },
    /**
     * CLI respects nested .gitignore files by default (since v13).
     * If you want to disable .gitignore cascade, use --no-gitignore option.
     */
    gitignore: {
        type: OPTION_TYPE_BOOLEAN,
        default: true,
    },
    // Options for Developer
    profile: {
        type: OPTION_TYPE_BOOLEAN,
    },
    secretlintrcJSON: {
        type: OPTION_TYPE_STRING,
    },
    // Experimental Options
    locale: {
        type: OPTION_TYPE_STRING,
    },
    // DEBUG option
    cwd: {
        type: OPTION_TYPE_STRING,
        default: process.cwd(),
    },
    debug: {
        type: OPTION_TYPE_BOOLEAN,
        default: false,
    },
    help: { type: OPTION_TYPE_BOOLEAN, default: false },
    version: { type: OPTION_TYPE_BOOLEAN, default: false },
    "no-config": {
        type: OPTION_TYPE_BOOLEAN,
        default: false,
    },
    "no-package": {
        type: OPTION_TYPE_BOOLEAN,
        default: false,
    },
    $schema: {
        type: OPTION_TYPE_BOOLEAN,
        default: false,
    },
    extension: {
        type: OPTION_TYPE_STRING,
    },
    reporter: {
        type: OPTION_TYPE_STRING,
    },
    slow: {
        type: OPTION_TYPE_STRING,
    },
    timeout: {
        type: OPTION_TYPE_STRING,
    },
    ui: {
        type: OPTION_TYPE_STRING,
    },
    "watch-ignore": {
        type: OPTION_TYPE_STRING,
    },
    diff: {
        type: OPTION_TYPE_BOOLEAN,
        default: false,
    },
};
const { values, positionals } = parseArgs({ options, allowPositionals: true, allowNegative: true });
export const cli = {
    input: positionals,
    flags: values,
};

const getStdin = async () => {
    return await text(process.stdin);
};
const readCliOptions = async ({ input = cli.input, flags = cli.flags }): Promise<SecretLintOptions> => {
    // if specify stdinFileName, read from stdin
    if (flags.stdinFileName) {
        const stdinContent = await getStdin();
        return {
            stdinContent,
            stdinFileName: flags.stdinFileName,
            outputFilePath: flags.output,
            ignoreFilePath: flags.secretlintignore,
            cwd: flags.cwd,
        };
    } else {
        return {
            filePathOrGlobList: input,
            outputFilePath: flags.output,
            ignoreFilePath: flags.secretlintignore,
            noGlob: flags.glob === false,
            respectGitignore: flags.gitignore !== false,
            cwd: flags.cwd,
        };
    }
};
export const run = async (
    input = cli.input,
    flags = cli.flags,
): Promise<{ exitStatus: number; stdout: string | null; stderr: Error | null }> => {
    if (flags.help) {
        return {
            exitStatus: 0,
            stdout: helpMessage,
            stderr: null,
        };
    }
    if (flags.version) {
        const packageJson = getPackageJson(import.meta.url);
        return {
            exitStatus: 0,
            stdout: packageJson?.version ?? "",
            stderr: null,
        };
    }
    // Profiling costs performance, so it is enabled only when --profile is specified
    // https://github.com/secretlint/secretlint/issues/1633
    secretLintProfiler.setEnabled(Boolean(flags.profile));
    // performance.now() starts at the start of the process
    const startup = performance.now();
    secretLintProfiler.mark({
        type: "secretlint>cli::start",
    });
    if (flags.debug) {
        const debug = await import("debug");
        debug.default?.enable?.("*secretlint*");
    }
    const cwd = flags.cwd;
    debug("input: %O", input);
    debug("flags: %O", flags);
    if (flags.init) {
        return runConfigCreator({
            cwd,
        });
    }
    const cliOptions = await readCliOptions({
        input,
        flags,
    });
    debug("cliOptions %O", cliOptions);

    // --profile prints the summary instead of the lint results
    // --format selects the format of the summary: "json" or text
    const createProfileOutput = () => {
        secretLintProfiler.mark({
            type: "secretlint>cli::end",
        });
        const cpuUsage = process.cpuUsage();
        const report = createProfileReport(secretLintProfiler.getStats(), {
            startup,
            // maxRSS is in kilobytes
            peakMemory: process.resourceUsage().maxRSS * 1024,
            cores: os.availableParallelism(),
            // in microseconds
            cpuTime: (cpuUsage.user + cpuUsage.system) / 1000,
        });
        return flags.format === "json"
            ? JSON.stringify(report, null, 4)
            : formatProfileReport(report, { cwd: flags.cwd });
    };
    try {
        const result = await runSecretLint({
            cliOptions,
            engineOptions: flags.secretlintrcJSON
                ? {
                      // Parse config string as JSON
                      configFileJSON: JSON.parse(flags.secretlintrcJSON),
                      cwd: cwd,
                      formatter: flags.format,
                      color: flags.color,
                      terminalLink: flags.terminalLink,
                      locale: flags.locale,
                      maskSecrets: flags.maskSecrets,
                  }
                : {
                      configFilePath: flags.secretlintrc,
                      cwd: cwd,
                      formatter: flags.format,
                      color: flags.color,
                      terminalLink: flags.terminalLink,
                      locale: flags.locale,
                      maskSecrets: flags.maskSecrets,
                  },
        });
        if (!flags.profile) {
            return result;
        }
        return {
            ...result,
            stdout: createProfileOutput(),
        };
    } catch (error) {
        if (flags.profile) {
            // the summary has what was recorded until the failure
            console.log(createProfileOutput());
        }
        throw error;
    }
};
