# Single-executable binary

[日本語](requirements.ja.md)

## About this document

The single-executable binary runs Secretlint without Node.js and without installing packages.
It has the built-in rules of Secretlint and the SARIF formatter, so a repository can lint with the recommended rules by downloading one file.
The parent Product is [Secretlint](../../product.md).

### Scope

- The platforms of the binary and where it is published
- Loading custom rules and configuration files from the disk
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

Scenario: When the configuration uses a custom rule, loading fails

- Given: `.secretlintrc.json` lists the custom rule `@secretlint/secretlint-rule-no-dotenv`, and it is not installed.
- When: The maintainer runs the binary.
- Then: The binary stops with an error that the rule module is not found.

Scenario: When a custom rule is installed in `node_modules`, the binary uses it

- Given: `.secretlintrc.json` lists a third-party rule, and `node_modules` of the current directory or of a directory above it has the package of the rule and its dependencies.
- When: The maintainer runs the binary on a file that the rule reports.
- Then: The binary reports the same problem as the npm package.

Scenario: When the configuration is written in JavaScript or TypeScript, the binary reads it

- Given: The configuration file is `.secretlintrc.js`, `.secretlintrc.cjs`, or `.secretlintrc.ts`.
- When: The maintainer runs the binary.
- Then: The binary lints with the rules of the configuration.

Scenario: When the directory has a `.env` or a `bunfig.toml`, the binary does not read them

- Given: The current directory has a `bunfig.toml` that preloads a script, and a `.env`.
- When: The maintainer runs the binary to lint the directory.
- Then: The script does not run, and the environment variables of the binary do not change.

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

##### Built-in formatter

The binary contains `@secretlint/secretlint-formatter-sarif` in the version of the binary.

##### Other packages

Custom rules, such as `@secretlint/secretlint-rule-no-dotenv` and third-party rules, are not in the binary.
The binary loads them from `node_modules`, in the same way as the rules that a configuration names by a path. It loads custom formatters in the same way.

##### Speed

The binary starts faster than the npm package, and lints with the built-in rules as fast as the npm package or faster.
On Linux and Windows, the code of a custom rule is interpreted, so a custom rule that loops over the characters of a file by itself is slower than in the npm package. A rule that uses regular expressions does not have this difference.
The macOS binaries do not interpret custom rules in this way, but they are larger and start slower than the Linux and Windows binaries.

##### Platforms

The binary is published on the GitHub Releases page for Linux x64 and arm64, Windows x64, and macOS x64 and arm64, with a SHA-256 checksum file.

##### Version

`secretlint --version` prints the version of Secretlint that the binary was built from.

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
The binary runs code of the linted repository only when the configuration names it: a configuration file in JavaScript or TypeScript, custom rules, and custom formatters.

## Open questions

None.
