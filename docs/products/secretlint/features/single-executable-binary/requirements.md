# Single-executable binary

[日本語](requirements.ja.md)

## About this document

The single-executable binary runs Secretlint without Node.js and without installing packages.
It has the built-in rules of Secretlint and the SARIF formatter, so a repository can lint with the recommended rules by downloading one file.
The binary does not have the feature of loading code from the disk, because linting with the built-in rules does not use it. It runs only the code that it has: it reads static configuration files only, and does not run a rule, a formatter, or a configuration file from the disk.
A static configuration file is a configuration file that is data and is read without running it, such as `.secretlintrc.json` (JSON) and `.secretlintrc.yaml` (YAML). A configuration file in JavaScript or TypeScript is a program, so it is not static.
The parent Product is [Secretlint](../../product.md).

### Scope

- The platforms of the binary and where it is published
- The static configuration files that the binary reads, and the code on the disk that it does not run
- The rules and formatters that the binary has
- `--init` and `--version` of the binary

### Out of scope

The other options of the command, which are the same as those of the `secretlint` npm package and are not written yet.
How the rule ids of the configuration file are resolved: [Configuration loading](../config-loading/requirements.md).

## User stories

### Lint without Node.js

As a CI and repository maintainer, I want to download one file and lint a repository with the recommended rules, so that I do not need to install Node.js or npm packages.

**Acceptance criteria:**

Scenario: When the binary creates a configuration, it lists the built-in rules

- Given: A directory without a configuration file, and the binary for the platform.
- When: The maintainer runs `secretlint --init`.
- Then: `.secretlintrc.json` is created with `@secretlint/secretlint-rule-preset-recommend` and `@secretlint/secretlint-rule-pattern`, and the command prints the path of the file.

Scenario: When a configuration file already exists, `--init` does not overwrite it

- Given: The directory has a file whose name starts with `.secretlintrc`.
- When: The maintainer runs `secretlint --init`.
- Then: The command prints that the configuration file already exists, exits with status 1, and the file is not changed.

Scenario: When the configuration uses the built-in rules, the binary lints with them

- Given: `.secretlintrc.json` lists `@secretlint/secretlint-rule-preset-recommend`, and no `node_modules` directory exists.
- When: The maintainer runs `secretlint "**/*"` on files that contain a secret.
- Then: The binary reports the secret and exits with status 1.

Scenario: When the configuration lists a built-in rule by its own id, the binary uses it

- Given: `.secretlintrc.json` lists `@secretlint/secretlint-rule-preset-canary` or `@secretlint/secretlint-rule-aws`, and no `node_modules` directory exists.
- When: The maintainer runs `secretlint "**/*"` on a file that contains an AWS access key.
- Then: The binary reports the key with `@secretlint/secretlint-rule-aws`.

Scenario: When the configuration has regular expressions of the repository, the binary lints with them

- Given: `.secretlintrc.json` lists `@secretlint/secretlint-rule-pattern` with a pattern in its options, and no `node_modules` directory exists.
- When: The maintainer runs the binary on a file that the pattern matches.
- Then: The binary reports the match with `@secretlint/secretlint-rule-pattern`.

Scenario: When the directory has a `.env` or a `bunfig.toml`, the binary does not read them

- Given: The current directory has a `bunfig.toml` that preloads a script, and a `.env`.
- When: The maintainer runs the binary to lint the directory.
- Then: The script does not run, and the environment variables of the binary do not change.

### Lint with only what the binary has

As a CI and repository maintainer, I want the binary to have only the features that linting with the built-in rules uses, so that what it does is decided by the binary and the static configuration file alone.

**Acceptance criteria:**

Scenario: When the configuration lists a rule that is not built-in, the binary stops

- Given: `.secretlintrc.json` lists `@secretlint/secretlint-rule-no-dotenv` or a third-party rule.
- When: The maintainer runs the binary.
- Then: The binary stops with an error that names the rule, says that the binary has only the built-in rules, and points to the `secretlint` npm package. No file is linted, and the exit status is 2.

Scenario: When the rule that is not built-in is installed in `node_modules`, the binary does not run it

- Given: `.secretlintrc.json` lists a third-party rule, and `node_modules` of the current directory has the package of the rule.
- When: The maintainer runs the binary.
- Then: The binary stops with the same error as without `node_modules`, and no code of the package is run.

Scenario: When the configuration file is JavaScript or TypeScript, the binary stops

- Given: The directory has `.secretlintrc.js`, `.secretlintrc.cjs`, or `.secretlintrc.ts`, and no other configuration file.
- When: The maintainer runs the binary.
- Then: The binary stops with an error that names the file, says that the binary reads static configuration files (JSON and YAML) only, and points to the `secretlint` npm package. The file is not run, no file is linted, and the exit status is 2. The default configuration is not used.

Scenario: When `--secretlintrc` names a JavaScript or TypeScript file, the binary stops

- Given: `config/secretlint.js` has a configuration.
- When: The maintainer runs the binary with `--secretlintrc config/secretlint.js`.
- Then: The binary stops with the same error, and the file is not run.

Scenario: When `.secretlintrc` is not JSON or YAML, the binary stops

- Given: `.secretlintrc` has JavaScript code.
- When: The maintainer runs the binary.
- Then: The binary stops with an error that names `.secretlintrc`, the code is not run, and the exit status is 2.

Scenario: When `--format` names a formatter that is not built-in, the binary stops

- Given: A configuration with the built-in rules, and a formatter in `node_modules` or in a file of the repository.
- When: The maintainer runs the binary with `--format` and the package name or the path of that formatter.
- Then: The binary stops with an error that names the formatter and lists the built-in formatters. The formatter is not run, and the exit status is 2.

Scenario: When a rule that is not built-in is disabled, the binary still stops

- Given: `.secretlintrc.json` lists a third-party rule with `"disabled": true`.
- When: The maintainer runs the binary.
- Then: The binary stops with the same error as for a rule that is not disabled.

Scenario: When the environment or the directory asks the runtime to load a script, the script does not run

- Given: A script file on the disk, and one of these names it: the `BUN_OPTIONS` environment variable with `--preload`, the `NODE_OPTIONS` environment variable with `--require`, or `bunfig.toml` of the current directory.
- When: The maintainer runs the binary to lint a file.
- Then: The script does not run.

### Output SARIF

As a CI and repository maintainer, I want to output SARIF from the binary, so that code scanning tools can read the result.

**Acceptance criteria:**

Scenario: When the SARIF formatter is chosen, the binary outputs SARIF

- Given: A configuration with the built-in rules.
- When: The maintainer runs the binary with `--format @secretlint/secretlint-formatter-sarif`.
- Then: The output is a SARIF document.

## KPIs

None. No metric has been defined for the binary.

## Functional requirements

### Built-in rules and formatters

**Overview:** The binary has all built-in rules and presets, and the SARIF formatter, and uses them when the configuration or the options name them.

**Input:** The rule ids of the configuration file, and the `--format` option.

**Output:** The same results as the npm package of the same version.

#### Applicable conditions

##### Built-in rules

The binary has every built-in rule and preset of the Secretlint version it was built from: the recommended preset, the canary preset, each rule of them by its own id, `@secretlint/secretlint-rule-pattern`, and `@secretlint/secretlint-rule-azure`.
The short forms of these ids, such as `@secretlint/preset-recommend`, also use them.

##### Built-in formatters

The binary contains `@secretlint/secretlint-formatter-sarif` in the version of the binary, and the formatters that come with Secretlint, such as `stylish`, `json`, and `mask-result`.

##### Speed

The binary starts faster than the npm package, and lints with the built-in rules as fast as the npm package or faster.

##### Platforms

The binary is published on the GitHub Releases page for Linux x64 and arm64, Windows x64, and macOS x64 and arm64, with a SHA-256 checksum file.

##### Version

`secretlint --version` prints the version of Secretlint that the binary was built from.

### Code outside the binary

**Overview:** Loading code from the disk is not a feature of the binary, because linting with the built-in rules does not use it. The binary runs only the code that it has, and does not load or run a rule, a formatter, or a configuration file in JavaScript or TypeScript from the disk.

**Input:** The configuration file, the `--secretlintrc` and `--format` options.

**Output:** The results of the built-in rules, or an error before any file is linted.

#### Applicable conditions

##### All platforms

The conditions are the same for the binaries of Linux, Windows, and macOS.
The feature is left out when the binary is built, so the binary has no option that turns the loading of code from the disk on.
The Docker image has the `secretlint` npm package, not the binary, so these conditions do not apply to it.

##### Static configuration files

The binary reads static configuration files only: `.secretlintrc.json`, `.secretlintrc.yaml`, `.secretlintrc.yml`, `.secretlintrc` as JSON or YAML, and the `secretlint` field of `package.json`. `--secretlintrc` names a file that is read as JSON or YAML, whatever its name is, and `--secretlintrcJSON` gives the configuration as a JSON string.
The search order and the default configuration are those of [Configuration loading](../config-loading/requirements.md).

##### Custom rules are not supported

The binary does not support custom rules, which are rules that are not built-in and come as a package. This is a limit of the binary. A preset that is not built-in is a custom rule too.
The limit is the same for a rule in a configuration file, in the `secretlint` field of `package.json`, and in `--secretlintrcJSON`, and for a rule with `"disabled": true`.
A rule that can be written as regular expressions is given as data, in the options of `@secretlint/secretlint-rule-pattern`.
A rule that needs its own code is used with the `secretlint` npm package, which loads the rule packages that are installed together with it.
This includes the rules of Secretlint that are not built-in: `@secretlint/secretlint-rule-no-dotenv`, `@secretlint/secretlint-rule-no-homedir`, `@secretlint/secretlint-rule-no-k8s-kind-secret`, and `@secretlint/secretlint-rule-secp256k1-privatekey`.

##### Code from a string

The binary does not make code from a string at run time: `eval` and `new Function` are not available in it.
A regular expression of the configuration is compiled as a regular expression, not as code.

##### What starts code

Only the arguments of the command and a static configuration file decide what the binary does. An environment variable or a file of the current directory does not make the binary load a script.

##### How it is checked

The test of the binary puts a rule package, a formatter, a configuration file in JavaScript, and a preload script on the disk. Each of them writes a file when it runs. The test runs the binary with them and checks that no such file is written.
The test runs for the binary of every platform that the release publishes.

#### Exceptional behavior

##### A rule is not built-in

The binary stops before linting, with the exit status 2. The error names every rule id of the configuration that is not built-in, says that the binary has only the built-in rules, and points to the `secretlint` npm package.
The binary does not look for the rule in `node_modules`, and does not skip the rule and continue, because the result would then look like a lint with all rules of the configuration.

##### A configuration file is JavaScript or TypeScript

When the first configuration file that the search finds is `.secretlintrc.js`, `.secretlintrc.cjs`, or `.secretlintrc.ts`, or `--secretlintrc` names such a file, the binary stops with the exit status 2. The error names the file, says that the binary reads static configuration files (JSON and YAML) only, and points to the `secretlint` npm package.
The binary does not skip the file, because it would then lint with the default configuration or with the configuration of a parent directory without a notice.
A `.secretlintrc` that is not JSON or YAML is an error in the same way.

##### A formatter is not built-in

The binary stops with the exit status 2. The error names the formatter and lists the built-in formatters.

## Data requirements

### Required data

None beyond the configuration file and the files to lint.

### Relationships

None.

### Personal information

None.

## External service dependencies

- **GitHub Releases**
    - **Related user stories:** Lint without Node.js
    - **Reason for dependency:** The binaries are downloaded from the release page of the repository.
    - **Contractual and usage decisions:** Public releases of an open source repository, free of charge.

## Security considerations

The binaries are not code-signed. A user checks a download with the checksum file.
The binary does not run code of the linted repository or of `node_modules`: it reads static configuration files only, and rules and formatters are the built-in ones only.
So the linted repository cannot run a program through the binary.
The binary also does not read `.env` and `bunfig.toml` of the current directory.
A regular expression of the configuration is data, but a slow one can still make a lint take long.

## Open questions

- **The macOS binaries and `BUN_BE_BUN`:** The macOS binaries are built in another way than the Linux and Windows binaries, and contain the Bun command. When the person who runs the binary sets the `BUN_BE_BUN` environment variable, the binary works as the `bun` command and can run a script. A linted repository cannot set it. The Design decides between building the macOS binaries like the others and accepting this as a known limit.
