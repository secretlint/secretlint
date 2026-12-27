# secretlint in Blood

An experiment, not a product: secretlint written again in [Blood](https://github.com/anomalyco/blood) v0.0.23, to compare its performance with the same features, the same logic, and the same output. It is not built or tested in CI.

The base is secretlint `ba2f51c` (v15.4.0 and #1916).

## What is the same

- All 139 built-in rules and both presets. `gen/rules.mjs` copies the keywords, the guards, the regular expressions, and the messages from `@secretlint/core`, so no condition is written by hand. The checks that rules have in JavaScript (such as the checksum of a GitHub token) are ported one by one.
- The algorithm: the n-gram filter, the automaton as the fallback, the check by line, and threads that start one by one during the file search, with the same constants.
- Options of rules, `rule-pattern`, `rule-filter-comments`, config files in JSON, JSON5, and YAML, the config search, globs, `.gitignore` and `.secretlintignore`, all 12 output formats, masking, standard input, Japanese messages, and `--init`.
- `lintSource()` and `applyMask()` in browsers, as WebAssembly.

## What is different

- Rules and formatters from npm packages, and config files in JavaScript or TypeScript, are not supported. They need a JavaScript engine.
- `@secretlint/secretlint-rule-example` is built in, because the tests of the command line use it.
- `--profile` prints a short summary of its own.
- An error prints its message without the stack of Node.js.
- The regular expression engine is written here for the syntax that the rules use and that users can write in `rule-pattern`.
- The hot table lookups of the filter do not use SIMD: `std.simd` of Blood 0.0.23 has no instruction that reads many table entries at once.

## Layout

| Directory | |
| --- | --- |
| `core` | Rules, scan, lint, config formats, output formats |
| `walker` | Globs, ignore files, file search |
| `cli` | The command: options, config search, threads |
| `wasm` | The module for browsers and its JavaScript side |
| `snap` | The driver of the tests in `test` |
| `gen` | Scripts that write the tables of rules, Unicode, and emoji |
| `test`, `bench`, `results` | Tests, measurements, and their results. The scripts have the paths of the machine that they ran on |

## Build

```sh
blood build slcli.main -o secretlint
blood build slwasm.sl_lint --target wasm32-unknown-unknown --emit cdylib -o wasm/sl.wasm
```

## Tests

| Test | Result |
| --- | --- |
| Snapshots of the rules (`output.json` of `@secretlint/core`), in 3 ways to run a scan | 576 / 576 each |
| Snapshots of the rules in Chromium (the other 9 need rules that exist only in the test) | 567 / 567 |
| Snapshots of the formatters | 23 / 23 |
| Snapshots of the command line | 32 / 32 |
| All tests of `packages/secretlint` that a binary can run | 73 pass, 5 fail |
| Configs, options, and errors, compared with secretlint on Node.js | 485 / 487 |
| Colors and links of 44 terminals | 176 / 176 |
| JSON output of the react, vscode, and linux repositories, for `recommend`, `canary`, and user patterns | identical |

The 5 failures: 1 loads a formatter in JavaScript, 3 read the report of `--profile`, and 1 replaces a module of Node.js in the test. The 2 differences are errors that name a module that Node.js could not load.

## Results

![Run time](results/time.png)

![Peak memory and size](results/memory.png)

`results/perf.json` also has the numbers for `canary` and for 1 CPU.
