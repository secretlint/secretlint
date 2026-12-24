# Single-executable binary design

[日本語](design.ja.md)

## About this document

This document describes how the binary of [Single-executable binary](requirements.md) is built and how it provides its built-in rules and formatter.
The parent Product is [Secretlint](../../product.md).

### Audience

People and agents who change the binary, its built-in rules and formatter, or its release.

### Prerequisites

`bun build --compile --aot` ([Bun AOT](https://bun.com/docs/compiler/aot)), and the resolver hooks of `@secretlint/resolver` described in [Configuration loading](../config-loading/requirements.md).

### Outside this document

The CLI itself (`secretlint/cli`), which the binary runs.

## Implementation approach

The binary is the `secretlint` CLI compiled by Bun into one executable: to machine code (AOT, ahead of time) for Linux and Windows, and with a JIT compiler for macOS. Resolver hooks serve the SARIF formatter from the executable instead of `node_modules`. The built-in rules come with `@secretlint/core`, which Bun bundles as a part of the CLI.
The sources are in `publish/binary-compiler/`.

### Entry point

`src/entry.ts` first imports `src/secretlint-resolver-hooks.ts`, then handles `--init` and `--version` itself, and runs `run()` of `secretlint/cli` for everything else.

`--init` writes a fixed `.secretlintrc.json` with the recommended preset and the pattern rule, because the Node.js `--init` reads the rule packages of `package.json`, which a binary user does not have.
It keeps the `--cwd` handling and the existing-config check of the Node.js CLI, and writes with the `wx` flag so that a file created at the same moment is not overwritten.
`--version` prints `SECRETLINT_VERSION`, which `build-binary.sh` inlines at compile time.

### Built-in rules and formatter

The built-in rules need no hook: the configuration loader finds them in the built-in table of `@secretlint/core` before it resolves a package, and Bun bundles `@secretlint/core` with the CLI.
So every built-in rule and preset, and their short forms, work in the binary in the same way as in the npm package.

`src/secretlint-resolver-hooks.ts` imports `@secretlint/secretlint-formatter-sarif` statically, so Bun bundles it into the executable.
It registers a resolve hook that returns the package name itself as the URL for this name, and an import hook that returns the imported module for it.
The formatter loader resolves and imports names through `@secretlint/resolver`, so this name never reaches the file system. Other names fall through to the normal resolution.

### TypeScript sources for the compiler

Bun makes faster machine code when it reads the types of the TypeScript sources than when it reads the built JavaScript.
So each package of the workspace has the `"aot"` condition as the first condition of its `exports`, and it points to the source: `"aot": "./src/index.ts"`. Only `bun compile` and `bun build --aot` use this condition ([Bun: libraries](https://bun.com/docs/compiler/libraries)). Node.js, TypeScript, and bundlers do not know it and use the next condition, so they load the built JavaScript as before.
The packages already publish `src/`, so the published packages have no new file. A program that compiles with the published packages gets the same machine code.
A new entry of `exports` needs the condition too. Without it the build works, but the entry is compiled from JavaScript.

### Code from the disk

These flags are for the AOT binaries:

`--aot-allow-code-from-disk` lets the binary load a configuration file in JavaScript or TypeScript, and custom rules and formatters. Bun interprets this code, because an AOT executable has no JIT compiler.
`--root ../..` gives the root of the repository. Without it the bundled packages are outside of the root, and the path from which a package in `node_modules` is resolved is wrong.

The JIT binaries for macOS get `--compile-autoload-package-json`, `--no-compile-autoload-dotenv`, and `--no-compile-autoload-bunfig`, so they read the same files at run time as the AOT binaries: `package.json` to find a package in `node_modules`, but not `.env` and `bunfig.toml`. They do not get `--root`, because a JIT binary does not find the worker thread with it.

### Build and release

`build-binary.sh` builds the binary of the platform that it runs on, because Bun can not compile AOT for another platform. With `--no-aot` it builds JIT binaries, also for other platforms.
The `publish-binary` job of the release workflow builds and tests the binaries after the npm packages are published. It runs on a machine of each platform for `linux-x64`, `linux-arm64`, and `windows-x64`. One more Linux machine cross-compiles `darwin-x64` and `darwin-arm64` with `--no-aot`, so neither the release nor a pull request waits for a macOS runner.
A macOS binary can not run on Linux. So `test:binary:darwin` first builds a Linux binary with the same flags and runs `test.sh` on it, and then builds the macOS binaries. No workflow runs the macOS binaries themselves.
The `create-release` job collects the binaries, checks that all five exist, writes `secretlint-<version>-sha256sum.txt`, and uploads them to the GitHub release.
The `binary-test` job of the test workflow builds and tests the binary on the same machines for each pull request.
`test.sh` checks `--init`, `--init` with an existing configuration and with `--cwd`, `--version`, `--help`, linting `**/*`, the worker thread, rules in `node_modules` with configurations in JSON, JavaScript, and TypeScript, the SARIF formatter, and that a large output of the `mask-result` formatter is written completely.

## Architecture and sequence diagrams

```mermaid
sequenceDiagram
    participant Entry as entry.ts
    participant Hooks as resolver hooks
    participant CLI as secretlint/cli
    participant Loader as config-loader
    Entry->>Hooks: register (sarif)
    Entry->>CLI: run()
    CLI->>Loader: loadConfig()
    Loader->>Loader: getBuiltinRule("@secretlint/secretlint-rule-preset-recommend")
    CLI->>Hooks: resolve "@secretlint/secretlint-formatter-sarif"
    Hooks-->>CLI: bundled module
```

## Data model and ER diagrams

None. The hooks map one package name, `@secretlint/secretlint-formatter-sarif`, to its module.

## APIs and interfaces

The interface is the command line of `secretlint`, plus `--init` and `--version` as described above.

## External service integration

GitHub Releases, through the release workflow.

## Data handling

Same as the CLI. `--init` writes one file in the working directory.

## Authentication and authorization notes

None.

## Security considerations

The binaries are not code-signed. The checksum file lets a user verify a download.

## Deployment notes

The version of `@secretlint/core` and the formatter is the version in the workspace at build time, so the binary and the npm packages of the same release have the same rules.

## Alternatives considered

### `bun build --compile` without `--aot`

It was the design for all platforms before, and it is still used for macOS. It builds all platforms on one machine, and a JIT compiler makes the code of custom rules fast. AOT was chosen for Linux and Windows because the binary is about half the size, starts about five times faster, and lints large repositories faster.
The earlier JIT binary could not load custom rules from `node_modules`, because it does not read `package.json` at run time unless `--compile-autoload-package-json` is given. It also read `.env` and `bunfig.toml` of the current directory, and `bunfig.toml` can run a script.

### AOT on macOS runners

It gives macOS the same size and speed as the other platforms, and tests the macOS binaries on macOS. It was not chosen because macOS runners of GitHub Actions are often not free: jobs were cancelled before they started, which blocks pull requests and the GitHub release.

### `--trim`

It makes the executable smaller by removing the parts of the runtime that the build does not use. It was not chosen because a custom rule can use such a part: `node:vm` and the locales of `Intl` were missing.

### Hooks for the built-in rules

Before the built-in rules moved into `@secretlint/core`, the binary served the recommended preset and the pattern rule with resolver hooks too. Only the packages in the hooks were available, so the canary preset and the rules by their own ids were not. Finding the rules in `@secretlint/core` removes that difference.

## Open questions

None.
