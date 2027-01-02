# Single-executable binary design

[日本語](design.ja.md)

## About this document

This document describes how the binary of [Single-executable binary](requirements.md) is built, how it provides its built-in rules and formatter, and how it is kept from loading code from the disk.
The parent Product is [Secretlint](../../product.md).

### Audience

People and agents who change the binary, its built-in rules and formatter, or its release.

### Prerequisites

`bun build --compile --aot` ([Bun AOT](https://bun.com/docs/compiler/aot)), and the resolver hooks of `@secretlint/resolver` described in [Configuration loading](../config-loading/requirements.md).

### Outside this document

The CLI itself (`secretlint/cli`), which the binary runs.

## Implementation approach

The binary is the `secretlint` CLI compiled by Bun into one executable: to machine code (AOT, ahead of time) for Linux and Windows, and with a JIT compiler for macOS. Resolver hooks serve the SARIF formatter from the executable instead of `node_modules`. The built-in rules come with `@secretlint/core`, which Bun bundles as a part of the CLI.
The binary does not load code from the disk. Two things make it so, and the second does not depend on the first:

1. **The built-in-only mode** of Secretlint, which the entry point of the binary turns on. In this mode Secretlint reads static configuration files only and resolves only built-in rules and formatters, and it stops with an error that says what to do.
2. **The build**, which leaves the loading of code out of the executable. Even if a path in Secretlint is missed, the runtime refuses to load the file.

The sources are in `publish/binary-compiler/`.

### Entry point

`src/entry.ts` first imports `src/secretlint-resolver-hooks.ts`, which registers the hooks and turns on the built-in-only mode. Then it handles `--init` and `--version` itself, and runs `run()` of `secretlint/cli` for everything else.
When `run()` throws, the entry point writes the error and exits with status 2, the same status as the `secretlint` command of the npm package for a fatal error.

`--init` writes a fixed `.secretlintrc.json` with the recommended preset and the pattern rule, because the Node.js `--init` reads the rule packages of `package.json`, which a binary user does not have.
It keeps the `--cwd` handling and the existing-config check of the Node.js CLI, and writes with the `wx` flag so that a file created at the same moment is not overwritten.
`--version` prints `SECRETLINT_VERSION`, which `build-binary.sh` inlines at compile time.

### Built-in rules and formatter

The built-in rules need no hook: the configuration loader finds them in the built-in table of `@secretlint/core` before it resolves a package, and Bun bundles `@secretlint/core` with the CLI.
So every built-in rule and preset, and their short forms, work in the binary in the same way as in the npm package.

`src/secretlint-resolver-hooks.ts` imports `@secretlint/secretlint-formatter-sarif` statically, so Bun bundles it into the executable.
It registers a resolve hook that returns the package name itself as the URL for this name, and an import hook that returns the imported module for it.
The formatter loader resolves and imports names through `@secretlint/resolver`, so this name never reaches the file system. Other names are not resolved, because the built-in-only mode is on.

### TypeScript sources for the compiler

Bun makes faster machine code when it reads the types of the TypeScript sources than when it reads the built JavaScript.
So each package of the workspace has the `"aot"` condition as the first condition of its `exports`, and it points to the source: `"aot": "./src/index.ts"`. Only `bun compile` and `bun build --aot` use this condition ([Bun: libraries](https://bun.com/docs/compiler/libraries)). Node.js, TypeScript, and bundlers do not know it and use the next condition, so they load the built JavaScript as before.
The packages already publish `src/`, so the published packages have no new file. A program that compiles with the published packages gets the same machine code.
A new entry of `exports` needs the condition too. Without it the build works, but the entry is compiled from JavaScript.

### The built-in-only mode

The built-in-only mode is one switch in `@secretlint/resolver`. The configuration loader and the formatter loader already resolve every package through this package, and the binary already registers its hooks there, so one switch reaches all three places that load code: rules, formatters, and configuration files.
The switch can be turned on and can not be turned off. Only the entry point of the binary turns it on. The `secretlint` command of the npm package never does, and no option or environment variable is connected to it.

With the mode on:

- **Resolver:** a name that no hook provides is not resolved, and importing it throws. Nothing is looked for in `node_modules`.
- **Rules:** the configuration loader looks up each rule id in the built-in table of `@secretlint/core` as before. For an id that is not there, it does not resolve a package, and records an error instead. It does so for a disabled rule too, because the lookup comes before `disabled` is read. After all ids are checked, it throws one error that names every such id.
- **Configuration files:** the configuration loader searches `.secretlintrc.json`, `.secretlintrc.jsonc`, `.secretlintrc.yaml`, `.secretlintrc.yml`, `.secretlintrc`, and the `secretlint` field of `package.json`, and reads a file without a known extension as JSON or YAML only. A file that `--secretlintrc` names is read in the same way, whatever its name is, but a name that ends with `.js`, `.cjs`, `.mjs`, `.ts`, `.cts`, or `.mts` is an error before the file is read.
- **A JavaScript or TypeScript file found first:** the search for static files would skip `.secretlintrc.js`, `.secretlintrc.cjs`, and `.secretlintrc.ts`. So the loader also looks for these names, without reading them, from the current directory up to the directory of the configuration that it found. If one of them would have been used in the normal mode, it throws an error that names the file. The order is the order of the normal mode: in one directory `.secretlintrc.json`, `.jsonc`, `.yaml`, and `.yml` come before them, and `.secretlintrc` and `package.json` come after them.
- **Formatters:** a name that is not built-in, or a path, is an error that lists the built-in formatters and `@secretlint/secretlint-formatter-sarif`.

### The build

The build leaves out what the built-in-only mode makes unused.

The AOT binaries for Linux and Windows are built without `--aot-allow-code-from-disk`. Without it the executable runs only the code that was compiled into it, and `import()`, `require()`, and a preload script of a file on the disk are refused by the runtime.
`--root ../..` stays. It gives the root of the repository, so that the bundled packages are inside the root.

The JIT binaries for macOS have no such flag, because a JIT executable can always compile code. They get `--disallow-code-generation-from-strings=strict`, which makes the runtime refuse to compile code that is not in the executable: a configuration file in JavaScript, a package in `node_modules`, and a formatter file. They keep `--no-compile-autoload-dotenv` and `--no-compile-autoload-bunfig`, and lose `--compile-autoload-package-json`, which was there to find packages in `node_modules`. They do not get `--root`, because a JIT binary does not find the worker thread with it.

Both kinds get `--trim`, which removes the parts of the runtime that the program does not use. In a JIT binary it also removes the `bun` command line. It was not used before because a custom rule could need a removed part, and the binary has no custom rules now.
The AOT binaries get `--disallow-code-generation-from-strings=strict` too, so `eval` and `new Function` are refused in the same way on every platform. Secretlint does not need them: the only place in the bundle that has them is a dependency of the SARIF formatter, and the formatter works without them.

### Build and release

`build-binary.sh` builds the binary of the platform that it runs on, because Bun can not compile AOT for another platform. With `--no-aot` it builds JIT binaries, also for other platforms.
The `publish-binary` job of the release workflow builds and tests the binaries after the npm packages are published. It runs on a machine of each platform for `linux-x64`, `linux-arm64`, and `windows-x64`. One more Linux machine cross-compiles `darwin-x64` and `darwin-arm64` with `--no-aot`, so neither the release nor a pull request waits for a macOS runner.
A macOS binary can not run on Linux. So `test:binary:darwin` first builds a Linux binary with the same flags and runs `test.sh` on it, and then builds the macOS binaries. No workflow runs the macOS binaries themselves.
The `create-release` job collects the binaries, checks that all five exist, writes `secretlint-<version>-sha256sum.txt`, and uploads them to the GitHub release.
The `binary-test` job of the test workflow builds and tests the binary on the same machines for each pull request.
`test.sh` checks `--init`, `--init` with an existing configuration and with `--cwd`, `--version`, `--help`, linting `**/*`, the worker thread, the built-in rules by their ids, the pattern rule, every built-in formatter and the SARIF formatter, and that a large output of the `mask-result` formatter is written completely.

`test.sh` also checks that code on the disk does not run. It puts these in the linted directory, and each of them writes a marker file when it runs: a rule package in `node_modules`, a disabled rule package, a formatter file, configuration files in JavaScript and TypeScript, a `.secretlintrc` with JavaScript code, and a script that `bunfig.toml`, `.env`, and `package.json` name. For each of them it runs the binary and checks the error message, the exit status 2, and that no marker file exists.

## Architecture and sequence diagrams

```mermaid
sequenceDiagram
    participant User as user
    participant Entry as entry.ts
    participant Resolver as @secretlint/resolver
    participant CLI as secretlint/cli
    participant Loader as config-loader
    participant Formatter as formatter
    User->>Entry: secretlint "**/*"
    Entry->>Resolver: register hooks (sarif)
    Entry->>Resolver: turn on the built-in-only mode
    Entry->>CLI: run()
    CLI->>Loader: loadConfig()
    Loader->>Resolver: is the built-in-only mode on?
    Loader->>Loader: find a static configuration file
    alt a JavaScript or TypeScript file is found first
        Loader-->>Entry: error with the file path
    else a rule id is not built-in
        Loader-->>Entry: error with all such rule ids
    else all rule ids are built-in
        Loader-->>CLI: configuration with the built-in rules
        CLI->>Formatter: format the results
        Formatter->>Resolver: resolve the formatter name
        alt the name is not built-in
            Formatter-->>Entry: error with the built-in names
        else built-in
            Formatter-->>CLI: output
        end
    end
    Entry-->>User: output, or the error and exit status 2
```

## Data model and ER diagrams

None. The hooks map one package name, `@secretlint/secretlint-formatter-sarif`, to its module.

## APIs and interfaces

The interface is the command line of `secretlint`, plus `--init` and `--version` as described above.

### The switch of `@secretlint/resolver`

`@secretlint/resolver` gets two functions: one turns the built-in-only mode on, and one tells if it is on. There is no function that turns it off, and `clearHooks()` does not change it.
The functions are for the distributions of Secretlint, not for users. A program that uses the packages as a library can call them, and then gets the same behavior as the binary.

### Errors

Each error is written to the standard error, and the exit status is 2. The messages have the same three parts: what was found, what the binary can do, and what the user can do.

A rule that is not built-in:

```
These rules are not built-in: secretlint-rule-example, @secretlint/secretlint-rule-no-dotenv
The secretlint binary has only the built-in rules and does not load rule packages.
To use these rules, use the secretlint npm package.
```

A configuration file in JavaScript or TypeScript:

```
/path/to/.secretlintrc.js is a JavaScript or TypeScript file, and the secretlint binary does not run it.
The secretlint binary reads static configuration files only: JSON and YAML.
Rewrite it as .secretlintrc.json, or use the secretlint npm package.
```

A formatter that is not built-in:

```
./formatter.js is not a built-in formatter, and the secretlint binary does not load formatter packages or files.
Available formatters: stylish, json, ...
```

## External service integration

GitHub Releases, through the release workflow.

## Data handling

Same as the CLI. `--init` writes one file in the working directory.

## Authentication and authorization notes

None.

## Security considerations

The binaries are not code-signed. The checksum file lets a user verify a download.

The built-in-only mode and the build together keep the binary from loading code of a configuration file or of the linted repository. The mode gives the error messages, and the build is what holds when a path in Secretlint is missed.
What the person who runs the binary sets by themselves is not covered, for example an environment variable of the runtime.
The macOS binaries are built on Linux and are not run by a workflow, so the check that code on the disk does not run is done on a Linux binary with the same flags.

## Deployment notes

The version of `@secretlint/core` and the formatter is the version in the workspace at build time, so the binary and the npm packages of the same release have the same rules.

Not loading code from the disk is a breaking change for a user of the binary who has a custom rule, a custom formatter, or a configuration file in JavaScript or TypeScript. It is released in a major version, Secretlint 16, with an entry in the migration guide that gives the two ways out: the npm package, or a static configuration with the pattern rule.
The exit status of the binary for a fatal error changes from 1 to 2 in the same release.

## Alternatives considered

### `bun build --compile` without `--aot`

It was the design for all platforms before, and it is still used for macOS. It builds all platforms on one machine, and a JIT compiler makes the code of custom rules fast. AOT was chosen for Linux and Windows because the binary is about half the size, starts about five times faster, and lints large repositories faster.
The earlier JIT binary could not load custom rules from `node_modules`, because it does not read `package.json` at run time unless `--compile-autoload-package-json` is given. It also read `.env` and `bunfig.toml` of the current directory, and `bunfig.toml` can run a script.

### AOT on macOS runners

It gives macOS the same size and speed as the other platforms, and tests the macOS binaries on macOS. It was not chosen because macOS runners of GitHub Actions are often not free: jobs were cancelled before they started, which blocks pull requests and the GitHub release.

### Only the build, without the built-in-only mode

It needs no change in the packages. It was not chosen because the errors then come from the runtime: they do not name the rule, say nothing about the npm package, and are different between the AOT and the JIT binaries. A rule that is not installed would also give another error than a rule that is installed.

### Checking in the entry point before `run()`

The entry point would read the configuration and check the rule ids and the formatter name itself. It was not chosen because the entry point would search the configuration file a second time with its own copy of the search order, and the loader would still need a way to read static files only.

### An option or an environment variable of the `secretlint` command

It would let a user of the npm package choose the built-in-only mode too. It was not chosen by the maintainer: a switch that a user can set is also a switch that can be left off, and it adds cases to explain and test. The npm package is the way to extend Secretlint, so it has no use for the mode.

### A hook that answers every name

The binary could register a resolve hook that answers every unknown name and an import hook that throws for it, with no new function in `@secretlint/resolver`. It was not chosen because it covers rules and formatters only, not configuration files, and because a failed resolution is the normal way to say that a package is missing.

### Hooks for the built-in rules

Before the built-in rules moved into `@secretlint/core`, the binary served the recommended preset and the pattern rule with resolver hooks too. Only the packages in the hooks were available, so the canary preset and the rules by their own ids were not. Finding the rules in `@secretlint/core` removes that difference.

## Open questions

- `--trim` is an experimental option of Bun. If it breaks a build or a built-in rule, the binary is built without it. The behavior does not depend on it, only the size of the file.
- The macOS and Windows binaries have not been built with these flags yet. The check of `test.sh` on the pull request of the implementation answers this.
