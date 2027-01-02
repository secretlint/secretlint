# Secretlint [![Actions Status](https://github.com/secretlint/secretlint/workflows/test/badge.svg)](https://github.com/secretlint/secretlint/actions?query=workflow%3A"test")

![Secretlint is that Pluggable linting tool to prevent committing credentials.](./docs/assets/SecretLintLP.png)

> Secretlint is a Pluggable linting tool to prevent committing credentials.

## Features

- **Scanner**: Find credentials in a project and report these
- **Project Friendly**: Easy to set up your project and integrate CI services
- **Pre-Commit Hook**: Prevent committing credential files
- **Pluggable**: Allow creating custom rule and flexible configuration
- **Documentation**: Describe the reason that rule detect it as secret

## Quick Demo

You can view secretlint linting result on <https://secretlint.github.io/>.

## Quick Start

You can try to use Secretlint on your project at one command.

If you already have installed Docker:

    docker run -v `pwd`:`pwd` -w `pwd` --rm -it secretlint/secretlint secretlint "**/*"

If you already have installed Node.js:

    npx secretlint "**/*"

After running, 
If you got empty result and exit status is `0`, your project is secure.
Otherwise, you got some error report, your project includes credential as raw data.

![An example of secretlint results](./docs/assets/secretlint-report-example.png)

You want to get continuous security, Please see following installation guide and setup pre-commit hook and CI.

## Installation

### Using Docker

**Prerequisites:** Require [Docker](https://docs.docker.com/install/)

Use our [Docker container](https://hub.docker.com/r/secretlint/secretlint) to get an environment with Node.js and secretlint running as fast as you can download them.

You can check all files under the current directory with secretlint by following command: 

    docker run -v `pwd`:`pwd` -w `pwd` --rm -it secretlint/secretlint secretlint "**/*"

[`secretlint/secretlint` docker container](https://hub.docker.com/r/secretlint/secretlint) work without configuration by design.

This Docker Image has the [built-in rules](#built-in-rules), such as [@secretlint/secretlint-rule-preset-recommend](./docs/rules/preset-recommend.md) and [@secretlint/secretlint-rule-pattern](./docs/rules/pattern.md), and this package:

- [@secretlint/secretlint-formatter-sarif](https://www.npmjs.com/package/@secretlint/secretlint-formatter-sarif)

For more details, please see [secretlint's Dockerfile](./publish/docker).

### Using Node.js

**Prerequisites:**  Require [Node.js 22.18.0+](https://nodejs.org/).

Upgrading from Secretlint v13? See the [migration guide](./docs/migrations/v13-to-v14.md).

Secretlint is written by JavaScript.
You can install Secretlint using [npm](https://www.npmjs.com/):

```
npm install secretlint --save-dev
```

You can run Secretlint on any file or directory like this:

```
npx secretlint "**/*"
```

Without a configuration file, Secretlint uses the [recommended rules](./docs/rules/preset-recommend.md).
To choose the rules and their options, set up a configuration file:

```
npx secretlint --init
```

:memo: Secretlint accepts file paths and [glob patterns](#glob-patterns). Wrap a glob pattern in double quotes, so that your shell does not expand it.

It is also possible to install Secretlint globally using `npm install --global`, but we do not recommend it. When you use [rule packages](#rule-packages), install them in the same place as Secretlint. For more details, see [Where to install rule packages](#where-to-install-rule-packages).

### Using Single-Executable Binary

**Prerequisites:** None

You can use `secretlint` command without Node.js by using a single-executable binary.

1. Download the latest binary from [Releases page](https://github.com/secretlint/secretlint/releases) 
2. Change the file permission to executable: `chmod +x ./secretlint`
3. Run `./secretlint "**/*"` to lint your project with the recommended rules
4. Run `./secretlint --init` to create a configuration file when you want to choose the rules

For more details, please see [publish/binary-compiler](./publish/binary-compiler) README.

## Usage

`secretlint --help` shows Usage.

    Secretlint CLI that scan secret/credential data.
    
    Usage
    $ secretlint [file|glob*]
    
    Note
    Glob patterns have the syntax of path.matchesGlob() of Node.js,
    and * and ** match dotfiles too: * ? ** [abc] {a,b} {1..3} @(a|b) !(a|b)
    https://github.com/secretlint/secretlint#glob-patterns
    
    Options
    --init             setup config file. Create .secretlintrc.json file from your package.json
    --format           [String] formatter name. Default: "stylish". Available Formatter: checkstyle, compact, github, jslint-xml, junit, pretty-error, stylish, tap, unix, json, mask-result, table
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


## Configuration

Secretlint has a configuration file `.secretlintrc.{json,jsonc,yaml,yml,js,cjs,ts}`.
Secretlint looks for it from the current directory up to the root. When none is found, Secretlint uses the recommended rules (`@secretlint/secretlint-rule-preset-recommend`).
`--secretlintrc <path>` names exactly one file: it is not looked for in the parent directories.

- Document: [Configuring Secretlint](./docs/configuration.md)

After running `secretlint --init`, you'll have a `.secretlintrc.json` file in your directory.

In it, you'll see some rules configured like this:

```json
{
  "rules": [
    {
      "id": "@secretlint/secretlint-rule-preset-recommend"
    }
  ]
}
```

`secretlint --init` always writes the recommended preset (or the canary preset when your `package.json` has it), and adds the other rule packages that it finds in your `package.json`.

The `id` property is the id of a rule.
The [built-in rules](#built-in-rules) and presets need no installation; add their ids to the `.secretlintrc` file.
To use a rule that is not built in, **install** its package and **add** the rule to the `.secretlintrc` file.

Each rule has same configuration pattern:

- `options`: Option definition for the rule. For more details, see each rule documentation
- `disabled`: If `disabled` is `true`, disable the rule
- `allowMessageIds`: `allowMessageIds` is an array of message id that you want to suppress error report
    - message id is defined in each rule and please see the rule documentation

### Example: `options`

For example, `@secretlint/secretlint-rule-example` has `allows` in `options`.
This `allows` option define a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string) that you want to ignore.

```json
{
  "rules": [
    {
      "id": "@secretlint/secretlint-rule-example",
      "options": {
        "allows": [
          "/dummy_secret/i"
        ]
      }
    }
  ]
}
```

When you use a preset like `@secretlint/secretlint-rule-preset-recommend`, you need to put the option in `rules`.

For example, an option for `@secretlint/secretlint-rule-preset-recommend > @secretlint/secretlint-rule-aws` 

```json5
{
  "rules": [
    {
      "id": "@secretlint/secretlint-rule-preset-recommend",
      "rules": [
        {
          "id": "@secretlint/secretlint-rule-aws",
            "options": {
              "allows": [
	            // it will be ignored
                "xxxx-xxxx-xxxx-xxxx-xxxx"
              ]
            }
        }
      ]
    }
  ]
}
```

### Example: `allowMessageIds`

For example, you have got following error report by run `secretlint`:

```
$ secretlint "**/*"

SECRET.txt
  1:8  error  [EXAMPLE_MESSAGE] found secret: SECRET  @secretlint/secretlint-rule-example

✖ 1 problem (1 error, 0 warnings)
```

This error's message id is `EXAMPLE_MESSAGE` in `@secretlint/secretlint-rule-example`.

If you want to ignore this error, please use `allowMessageIds`.

```json
{
  "rules": [
    {
      "id": "@secretlint/secretlint-rule-example",
      "allowMessageIds": ["EXAMPLE_MESSAGE"]
    }
  ]
}
```

When you use a preset like `@secretlint/secretlint-rule-preset-recommend`, you need to put the option in `rules`.

For example, If you want to ignore "AWSAccountID" and "AWSAccessKeyID" of "@secretlint/secretlint-rule-aws", you can write following.

```json5
{
  "rules": [
    {
      "id": "@secretlint/secretlint-rule-preset-recommend",
      "rules": [
        {
          "id": "@secretlint/secretlint-rule-aws",
          "allowMessageIds": ["AWSAccountID", "AWSAccessKeyID"]
        }
      ]
    }
  ]
}
```

### Ignoring files via `.gitignore` and `.secretlintignore`

Secretlint walks the file system the same way Git does, honouring nested `.gitignore` files. A file or directory matched by any `.gitignore` along the path from the working directory to the file is skipped.

`.secretlintignore` works the same way as `.gitignore` and is consulted in addition. A file is skipped when any of these sources ignores it:

- Built-in ignores: `.git` and `node_modules` directories, the `.secretlintrc` family, and `.secretlintignore` files, at any depth (also outside the working directory).
- `.secretlintignore` in each directory (cascaded).
- Each directory's `.gitignore` (cascaded).
- The file given by `--secretlintignore`.

Each ignore file works like a `.gitignore`:

- A rule is relative to the directory of its file. For `--secretlintignore`, that is the working directory.
- A `!` rule brings back a file only from the same source.
- Outside the working directory (`secretlint "../shared/**/*"`), only the built-in ignores apply.

To scan files that `.gitignore` ignores, pass `--no-gitignore`. See [the examples in Configuring Secretlint](docs/configuration.md#secretlintignore).

#### `--secretlintignore`

Everything is relative to the working directory (`cwd`). secretlint always reads `.secretlintignore` in every directory it walks. With the option, it also reads the given file, resolved from `cwd`, and its patterns are matched from `cwd` (like Git's [`core.excludesFile`](https://git-scm.com/docs/gitignore)). Like the other sources, a `!` rule in it only re-includes what the same file ignores.

Example project (`cwd` is `project/`):

```
project/
├── .secretlintignore        # contains: a.txt
├── config/ignore            # contains: b.txt
├── a.txt
├── b.txt
└── sub/
    ├── .secretlintignore    # contains: c.txt
    └── c.txt
```

| Command (run in `project/`)                              | Ignore rules used                                                 | Scanned `.txt` files          |
| -------------------------------------------------------- | ----------------------------------------------------------------- | ----------------------------- |
| `secretlint "**/*"`                                      | `.secretlintignore`, `sub/.secretlintignore`                      | `b.txt`                       |
| `secretlint "**/*" --secretlintignore=config/ignore`     | `.secretlintignore`, `sub/.secretlintignore`, and `config/ignore` | none                          |
| `secretlint "**/*" --secretlintignore=/abs/path/ignore`  | `.secretlintignore` files, and `/abs/path/ignore` from `project/` | depends on the file           |
| `secretlint "**/*" --secretlintignore=missing`           | `.secretlintignore` files; prints `ignore file not found` warning | `b.txt`                       |

`.secretlintignore` and `.secretlintrc*` files themselves are never scanned.

Symlinks are not followed. This prevents a symlink inside the project from pulling in files outside the working directory. It is the same for a symlink found while walking and for a symlink written in an argument: `secretlint "**/*"`, `secretlint link`, `secretlint link/file.txt`, and `secretlint "link/**/*"` all leave the target of `link` alone. To scan the target, pass its real path, or run secretlint in that directory:

```
secretlint "path/to/target/**/*"
```

To scan files that are gitignored — for example, a `.env` file in a project where `.env` is gitignored — pass `--no-gitignore`:

```
secretlint --no-gitignore "**/*"
```

> **Migrating to v13:**
> - `.gitignore` is now respected by default. Previously, secretlint scanned all matching files regardless of `.gitignore`. Pass `--no-gitignore` to restore the previous behaviour.
> - The file arguments have the syntax of [Glob patterns](#glob-patterns) (brace expansion, `**`, character classes, …). The cascaded ignore stack (`.gitignore`, `.secretlintignore`, and the built-in ignore list) follows standard `.gitignore` semantics, which does NOT support brace expansion — write `**/.cache` rather than `**/{cache,tmp}` for ignore patterns.
> - An argument that is the path of an existing file or directory is used as that path, even if the name has glob characters (`[`, `(`, `{`, `?`). Any other argument is a glob pattern. See [Glob patterns](#glob-patterns). Pass `--no-glob` to treat every argument as a path.
> - Symlinks (both files and directories) are not followed, also when the symlink is written in an argument. Pass the real path to scan the target.

### Glob patterns

Secretlint reads each file argument in this order:

1. With `--no-glob`, every argument is a path.
2. An argument that is the path of an existing file or directory is that path, even when its name has `[`, `{`, `(`, or `?`. A directory selects all files in it.
3. Any other argument is a glob pattern.

The syntax of a glob pattern is the one of [`path.matchesGlob()`](https://nodejs.org/docs/latest-v24.x/api/path.html#pathmatchesglobpath-pattern) of Node.js. Secretlint matches the patterns by itself, without a glob library.

| Syntax | Matches | Example |
| ------ | ------- | ------- |
| `*` | Any characters in a file or directory name | `*.js` matches `a.js` and `.eslintrc.js` |
| `?` | One character in a file or directory name | `?.txt` matches `a.txt` |
| `**` | Any number of directories, including none, when it is a whole part between `/` | `src/**/*.ts` matches `src/a.ts` and `src/x/y/a.ts` |
| `[abc]`, `[a-z]` | One of the characters | `file[0-9].txt` |
| `[!abc]`, `[^abc]` | One character that is not in the list | `[!.]*` |
| `[[:alpha:]]` | One character of a named class, such as `[:alpha:]`, `[:digit:]`, and `[:upper:]` | `[[:digit:]].txt` |
| `{a,b}` | Each member. Braces are expanded first, so a member can have `/` and other syntax | `**/*.{js,ts}` matches `.js` and `.ts` files |
| `{1..3}`, `{a..c}` | Each member of the sequence. `{01..10}` and `{1..9..2}` work too | `log{1..3}.txt` |
| `@(a\|b)` | One of the alternatives | `*.@(js\|ts)` |
| `?(a\|b)` | None or one of the alternatives | `index?(.min).js` |
| `*(a\|b)` | Any number of the alternatives, including none | `*(a\|b).txt` |
| `+(a\|b)` | One or more of the alternatives | `+(a\|b).txt` |
| `!(a\|b)` | Anything but the alternatives | `!(*.min).js` |
| `!` at the start | Leaves out the files that the rest of the pattern matches | `secretlint "**/*" "!**/*.test.js"` |

- `\` is a path separator, so `src\*.js` works on Windows. There is no escape character: pass a path that exists, or use `--no-glob`, for a name with a special character.
- `**` at the end needs one name or more after it: `src/**` matches `src/a.js`, not `src` itself.
- `**` that is not a whole part between `/` is the same as `*`: `src/**.js` does not match `src/x/a.js`.
- `[abc]` is always one of the characters: `**/[param]/*.ts` does not match the directory `[param]`. `(` and `)` without one of `@?*+!` before them are the characters themselves, so `app/(group)/**/*` matches the directory `(group)`.
- Braces without `,` or a sequence (`{a}`), and syntax that is not closed (`[a`, `{a,b`, `@(a`), are the characters themselves.

Secretlint differs from Node.js in two points:

- `*`, `?`, `[...]`, and `**` match names that start with `.` too, so `**/*` selects `.env` and the files in `.github/`. Node.js does not match them. A secret is often in such a file.
- The case of letters is not ignored on any platform. Node.js ignores it on Windows and macOS.

Matching does not use a regular expression, so a pattern such as `*a*a*a*a*b` does not take a long time for a long path (ReDoS). A pattern is an error if it is longer than 4096 characters, if its braces expand to more than 1024 patterns, or if it is too complex in another way.

Braces are supported in these patterns because they are written side by side on one command line, where `{a,b}` is a useful short form.
The ignore files (`.gitignore` and `.secretlintignore`) do not support braces, as in Git: write one rule on each line instead.

### Binary files and text encodings

Secretlint decides whether a file is text or binary from its first 8,000 bytes, whatever its extension is. A file is binary only if it has a NUL byte there, is not valid UTF-8, and has another control character that text does not have. Most rules check only text, so they skip a binary file without a message.

Any other file is text and is read as UTF-8. A UTF-16 file is read as UTF-16 only if it starts with a byte order mark (BOM). Secretlint does not guess other encodings, so convert a UTF-16 file without a BOM to UTF-8 to check it.

### Ignoring by comment

[@secretlint/secretlint-rule-filter-comments](./docs/rules/filter-comments.md) supports ignoring comment like `secretlint-disable`.

```
// secretlint-disable

THIS IS SECRET, BUT IT WILL BE IGNORED

// secretlint-enable
```

For more details, please see [Configuring Secretlint](./docs/configuration.md).

## Use Cases

### Mask secrets in the output (Default behavior)

Secretlint masks the secrets that it finds in the output of all built-in formatters by default. This is useful to prevent accidental secret exposure in CI logs, terminal output, or when using AI agent tools.

```bash
# Secrets are masked by default
$ secretlint "**/*"
```

To show actual secret values in the output, use `--no-maskSecrets`:

```bash
$ secretlint --no-maskSecrets "**/*"
```

### Fix secrets

Secretlint can not fix the secrets automatically.
However, It is useful that `--format=mask-result` mask the secrets of input file.

For example, you can mask the secrets of `.zsh_history` file and overwrite it.

```bash
$ secretlint .zsh_history --format=mask-result --output=.zsh_history
```

## Built-in Rules

Secretlint has these rules as built-in rules. You do not need to install a package for them: list the rule id in the configuration file.

These rules are in [@secretlint/secretlint-rule-preset-recommend](./docs/rules/preset-recommend.md), so they run when the configuration file has the preset or when there is no configuration file.

- [@secretlint/secretlint-rule-npm](./docs/rules/npm.md)
- [@secretlint/secretlint-rule-aws](./docs/rules/aws.md)
- [@secretlint/secretlint-rule-gcp](./docs/rules/gcp.md)
- [@secretlint/secretlint-rule-github](./docs/rules/github.md)
- [@secretlint/secretlint-rule-gitlab](./docs/rules/gitlab.md)
- [@secretlint/secretlint-rule-privatekey](./docs/rules/privatekey.md)
- [@secretlint/secretlint-rule-basicauth](./docs/rules/basicauth.md)
- [@secretlint/secretlint-rule-slack](./docs/rules/slack.md)
- [@secretlint/secretlint-rule-sendgrid](./docs/rules/sendgrid.md)
- [@secretlint/secretlint-rule-shopify](./docs/rules/shopify.md)
- [@secretlint/secretlint-rule-stripe](./docs/rules/stripe.md)
- [@secretlint/secretlint-rule-openai](./docs/rules/openai.md)
- [@secretlint/secretlint-rule-anthropic](./docs/rules/anthropic.md)
- [@secretlint/secretlint-rule-grafana](./docs/rules/grafana.md)
- [@secretlint/secretlint-rule-groq](./docs/rules/groq.md)
- [@secretlint/secretlint-rule-linear](./docs/rules/linear.md)
- [@secretlint/secretlint-rule-1password](./docs/rules/1password.md)
- [@secretlint/secretlint-rule-database-connection-string](./docs/rules/database-connection-string.md)
- [@secretlint/secretlint-rule-databricks](./docs/rules/databricks.md)
- [@secretlint/secretlint-rule-hashicorp-vault](./docs/rules/hashicorp-vault.md)
- [@secretlint/secretlint-rule-vercel](./docs/rules/vercel.md)
- [@secretlint/secretlint-rule-docker](./docs/rules/docker.md)
- [@secretlint/secretlint-rule-figma](./docs/rules/figma.md)
- [@secretlint/secretlint-rule-cloudflare](./docs/rules/cloudflare.md)
- [@secretlint/secretlint-rule-tailscale](./docs/rules/tailscale.md)
- [@secretlint/secretlint-rule-huggingface](./docs/rules/huggingface.md)
- [@secretlint/secretlint-rule-notion](./docs/rules/notion.md)
- [@secretlint/secretlint-rule-digitalocean](./docs/rules/digitalocean.md)
- [@secretlint/secretlint-rule-doppler](./docs/rules/doppler.md)
- [@secretlint/secretlint-rule-nuntiq](./docs/rules/nuntiq.md)
- [@secretlint/secretlint-rule-postman](./docs/rules/postman.md)
- [@secretlint/secretlint-rule-pypi](./docs/rules/pypi.md)
- [@secretlint/secretlint-rule-replicate](./docs/rules/replicate.md)
- [@secretlint/secretlint-rule-rubygems](./docs/rules/rubygems.md)
- [@secretlint/secretlint-rule-sentry](./docs/rules/sentry.md)
- [@secretlint/secretlint-rule-supabase](./docs/rules/supabase.md)
- [@secretlint/secretlint-rule-telegram](./docs/rules/telegram.md)
- [@secretlint/secretlint-rule-filter-comments](./docs/rules/filter-comments.md)

These rules are in [@secretlint/secretlint-rule-preset-canary](./docs/rules/preset-canary.md), and are not in the recommended preset yet. They run when the configuration file has the canary preset or lists their rule id.

- [@secretlint/secretlint-rule-posthog](./docs/rules/posthog.md)
- [@secretlint/secretlint-rule-mongodb-atlas](./docs/rules/mongodb-atlas.md)
- [@secretlint/secretlint-rule-resend](./docs/rules/resend.md)
- [@secretlint/secretlint-rule-langsmith](./docs/rules/langsmith.md)
- [@secretlint/secretlint-rule-openrouter](./docs/rules/openrouter.md)
- [@secretlint/secretlint-rule-xai](./docs/rules/xai.md)
- [@secretlint/secretlint-rule-azure-key](./docs/rules/azure-key.md)
- [@secretlint/secretlint-rule-terraform-cloud](./docs/rules/terraform-cloud.md)
- [@secretlint/secretlint-rule-atlassian](./docs/rules/atlassian.md)
- [@secretlint/secretlint-rule-heroku](./docs/rules/heroku.md)
- [@secretlint/secretlint-rule-crates-io](./docs/rules/crates-io.md)
- [@secretlint/secretlint-rule-planetscale](./docs/rules/planetscale.md)
- [@secretlint/secretlint-rule-mapbox](./docs/rules/mapbox.md)
- [@secretlint/secretlint-rule-buildkite](./docs/rules/buildkite.md)
- [@secretlint/secretlint-rule-sourcegraph](./docs/rules/sourcegraph.md)
- [@secretlint/secretlint-rule-dynatrace](./docs/rules/dynatrace.md)
- [@secretlint/secretlint-rule-perplexity](./docs/rules/perplexity.md)
- [@secretlint/secretlint-rule-typeform](./docs/rules/typeform.md)
- [@secretlint/secretlint-rule-paddle](./docs/rules/paddle.md)
- [@secretlint/secretlint-rule-polar](./docs/rules/polar.md)
- [@secretlint/secretlint-rule-shippo](./docs/rules/shippo.md)
- [@secretlint/secretlint-rule-neon](./docs/rules/neon.md)
- [@secretlint/secretlint-rule-netlify](./docs/rules/netlify.md)
- [@secretlint/secretlint-rule-flyio](./docs/rules/flyio.md)
- [@secretlint/secretlint-rule-sonarqube](./docs/rules/sonarqube.md)
- [@secretlint/secretlint-rule-langfuse](./docs/rules/langfuse.md)
- [@secretlint/secretlint-rule-together](./docs/rules/together.md)
- [@secretlint/secretlint-rule-age](./docs/rules/age.md)
- [@secretlint/secretlint-rule-tavily](./docs/rules/tavily.md)
- [@secretlint/secretlint-rule-firecrawl](./docs/rules/firecrawl.md)
- [@secretlint/secretlint-rule-discord](./docs/rules/discord.md)
- [@secretlint/secretlint-rule-nuget](./docs/rules/nuget.md)
- [@secretlint/secretlint-rule-pinecone](./docs/rules/pinecone.md)
- [@secretlint/secretlint-rule-pulumi](./docs/rules/pulumi.md)
- [@secretlint/secretlint-rule-wandb](./docs/rules/wandb.md)
- [@secretlint/secretlint-rule-runpod](./docs/rules/runpod.md)
- [@secretlint/secretlint-rule-prefect](./docs/rules/prefect.md)
- [@secretlint/secretlint-rule-circleci](./docs/rules/circleci.md)
- [@secretlint/secretlint-rule-brevo](./docs/rules/brevo.md)
- [@secretlint/secretlint-rule-hubspot](./docs/rules/hubspot.md)
- [@secretlint/secretlint-rule-newrelic](./docs/rules/newrelic.md)
- [@secretlint/secretlint-rule-contentful](./docs/rules/contentful.md)
- [@secretlint/secretlint-rule-airtable](./docs/rules/airtable.md)
- [@secretlint/secretlint-rule-square](./docs/rules/square.md)
- [@secretlint/secretlint-rule-convex](./docs/rules/convex.md)
- [@secretlint/secretlint-rule-aikido](./docs/rules/aikido.md)
- [@secretlint/secretlint-rule-apify](./docs/rules/apify.md)
- [@secretlint/secretlint-rule-clojars](./docs/rules/clojars.md)
- [@secretlint/secretlint-rule-cockroachdb](./docs/rules/cockroachdb.md)
- [@secretlint/secretlint-rule-confluent](./docs/rules/confluent.md)
- [@secretlint/secretlint-rule-flutterwave](./docs/rules/flutterwave.md)
- [@secretlint/secretlint-rule-gitbook](./docs/rules/gitbook.md)
- [@secretlint/secretlint-rule-jfrog](./docs/rules/jfrog.md)
- [@secretlint/secretlint-rule-jwk](./docs/rules/jwk.md)
- [@secretlint/secretlint-rule-loops](./docs/rules/loops.md)
- [@secretlint/secretlint-rule-portainer](./docs/rules/portainer.md)
- [@secretlint/secretlint-rule-thunderstore](./docs/rules/thunderstore.md)
- [@secretlint/secretlint-rule-wakatime](./docs/rules/wakatime.md)
- [@secretlint/secretlint-rule-xendit](./docs/rules/xendit.md)
- [@secretlint/secretlint-rule-yandex-cloud](./docs/rules/yandex-cloud.md)
- [@secretlint/secretlint-rule-adobe](./docs/rules/adobe.md)
- [@secretlint/secretlint-rule-asaas](./docs/rules/asaas.md)
- [@secretlint/secretlint-rule-browserbase](./docs/rules/browserbase.md)
- [@secretlint/secretlint-rule-cal-com](./docs/rules/cal-com.md)
- [@secretlint/secretlint-rule-canva](./docs/rules/canva.md)
- [@secretlint/secretlint-rule-cerebras](./docs/rules/cerebras.md)
- [@secretlint/secretlint-rule-datastax-astra](./docs/rules/datastax-astra.md)
- [@secretlint/secretlint-rule-daytona](./docs/rules/daytona.md)
- [@secretlint/secretlint-rule-deno-deploy](./docs/rules/deno-deploy.md)
- [@secretlint/secretlint-rule-devcycle](./docs/rules/devcycle.md)
- [@secretlint/secretlint-rule-devin](./docs/rules/devin.md)
- [@secretlint/secretlint-rule-dropbox](./docs/rules/dropbox.md)
- [@secretlint/secretlint-rule-duffel](./docs/rules/duffel.md)
- [@secretlint/secretlint-rule-e2b](./docs/rules/e2b.md)
- [@secretlint/secretlint-rule-helicone](./docs/rules/helicone.md)
- [@secretlint/secretlint-rule-infracost](./docs/rules/infracost.md)
- [@secretlint/secretlint-rule-kong-konnect](./docs/rules/kong-konnect.md)
- [@secretlint/secretlint-rule-labelbox](./docs/rules/labelbox.md)
- [@secretlint/secretlint-rule-launchdarkly](./docs/rules/launchdarkly.md)
- [@secretlint/secretlint-rule-lichess](./docs/rules/lichess.md)
- [@secretlint/secretlint-rule-llamacloud](./docs/rules/llamacloud.md)
- [@secretlint/secretlint-rule-mailersend](./docs/rules/mailersend.md)
- [@secretlint/secretlint-rule-mercury](./docs/rules/mercury.md)
- [@secretlint/secretlint-rule-nvidia](./docs/rules/nvidia.md)
- [@secretlint/secretlint-rule-nylas](./docs/rules/nylas.md)
- [@secretlint/secretlint-rule-octopus-deploy](./docs/rules/octopus-deploy.md)
- [@secretlint/secretlint-rule-onesignal](./docs/rules/onesignal.md)
- [@secretlint/secretlint-rule-persona](./docs/rules/persona.md)
- [@secretlint/secretlint-rule-pinterest](./docs/rules/pinterest.md)
- [@secretlint/secretlint-rule-render](./docs/rules/render.md)
- [@secretlint/secretlint-rule-telnyx](./docs/rules/telnyx.md)
- [@secretlint/secretlint-rule-trigger-dev](./docs/rules/trigger-dev.md)
- [@secretlint/secretlint-rule-tuist](./docs/rules/tuist.md)
- [@secretlint/secretlint-rule-val-town](./docs/rules/val-town.md)
- [@secretlint/secretlint-rule-zuplo](./docs/rules/zuplo.md)
- [@secretlint/secretlint-rule-adafruit-io](./docs/rules/adafruit-io.md)
- [@secretlint/secretlint-rule-bitbucket-data-center](./docs/rules/bitbucket-data-center.md)
- [@secretlint/secretlint-rule-easypost](./docs/rules/easypost.md)
- [@secretlint/secretlint-rule-samsara](./docs/rules/samsara.md)
- [@secretlint/secretlint-rule-unkey](./docs/rules/unkey.md)
- [@secretlint/secretlint-rule-baseten](./docs/rules/baseten.md)
- [@secretlint/secretlint-rule-godaddy](./docs/rules/godaddy.md)

These rules are not in a preset. They run only when the configuration file lists their rule id.

- [@secretlint/secretlint-rule-azure](./docs/rules/azure.md)
- [@secretlint/secretlint-rule-pattern](./docs/rules/pattern.md)

Secretlint also has built-in rule presets.

- [@secretlint/secretlint-rule-preset-recommend](./docs/rules/preset-recommend.md)
    - Recommended rule set
- [@secretlint/secretlint-rule-preset-canary](./docs/rules/preset-canary.md)
    - Rules that are planned for the recommended rule set

## Rule Packages

Secretlint also publishes these rules as npm packages. Install a package to use it.

- [@secretlint/secretlint-rule-secp256k1-privatekey](./packages/@secretlint/secretlint-rule-secp256k1-privatekey)
- [@secretlint/secretlint-rule-no-k8s-kind-secret](./packages/@secretlint/secretlint-rule-no-k8s-kind-secret)
- [@secretlint/secretlint-rule-no-homedir](./packages/@secretlint/secretlint-rule-no-homedir)
- [@secretlint/secretlint-rule-no-dotenv](./packages/%40secretlint/secretlint-rule-no-dotenv)

### Where to install rule packages

When you install Secretlint as an npm package, it looks for rule packages and formatter packages from the place where Secretlint itself is installed.
It does not look for them from the current directory or the directory of the configuration file, so install them in the same place as Secretlint.
The [built-in rules](#built-in-rules) are a part of Secretlint, and they work in any place.

The following examples use `@secretlint/secretlint-rule-no-dotenv`.

#### npm and pnpm

Install both in your project:

```
npm install --save-dev secretlint @secretlint/secretlint-rule-no-dotenv
```

#### pnpm with the global virtual store

[The global virtual store](https://pnpm.io/global-virtual-store) (`virtualStoreType: global`, or `enableGlobalVirtualStore: true` in older versions) puts the files of Secretlint outside your project.
Secretlint still finds the rule packages of your project when you run `node_modules/.bin/secretlint`, for example with `npx secretlint`, `pnpm exec secretlint`, or a Git hook.

[`extendNodePath: false`](https://pnpm.io/settings/node-modules) in the settings of pnpm is not supported, because Secretlint then cannot know where your project is.

In a workspace, a rule package of a member is not found when [`hoistPattern`](https://pnpm.io/settings/node-modules) excludes it, because pnpm shows only the root of the workspace. In this case, start the file through the link in the member:

```
node node_modules/secretlint/bin/secretlint.js "**/*"
```

#### pnpm with `--global`

pnpm 11 and later put [each global package in its own directory](https://pnpm.io/global-packages).
Join the names with a comma to install Secretlint and the rule packages together:

```
pnpm add --global secretlint,@secretlint/secretlint-rule-no-dotenv
```

#### mise

[The npm backend of mise](https://mise.jdx.dev/dev-tools/backends/npm.html) installs each tool in its own place.
Install the rule packages together with Secretlint, using the `with` option (mise 2026.12.22 or later):

```toml
[tools]
"npm:secretlint" = { version = "15.5.0", with = ["@secretlint/secretlint-rule-no-dotenv@15.5.0"] }
```

## Custom Rules

You can create own secretlint rule.

You want to get a secretlint rule suitable for your project and you can create it!
A secretlint rule is a just npm package.

If you want to know creating secretlint rule, please see [docs/secretlint-rule.md](docs/secretlint-rule.md).

## Integrations

### Pre-commit Hook per project

You can use Secretlint with some pre-commit tool.
This can prevent to commit secret data by linting with Secretlint.

Applying secretlint to the project and improve security on team developing.

#### [Husky](https://github.com/typicode/husky) + [lint-staged](https://github.com/okonet/lint-staged)

**Use Case:** If you want to introduce secretlint to Node.js project, this combination is useful.

Install [Husky](https://github.com/typicode/husky) and [lint-staged](https://github.com/okonet/lint-staged):

```
npx husky-init && npm install lint-staged --save-dev
```

Add hooks to `.husky/pre-commit`:

```
npx husky add .husky/pre-commit "npx --no-install lint-staged"
```

Edit `package.json`:

```json5
{
  // add "lint-staged" field
  "lint-staged": {
    "*": [
      "secretlint --no-glob"
    ]
  }
}
```

> **Note:** The `--no-glob` flag is required because lint-staged passes literal file paths that may contain glob special characters (e.g., `(group)` or `[param]` routing patterns used by Next.js, SvelteKit, etc.).

This means that check each staged file by Secretlint before commit. 

#### [pre-commit](https://github.com/pre-commit/pre-commit)

**Use Case:** You have a project that is developing with Docker. Easy to integrate to secretlint.

Install [pre-commit](https://pre-commit.com/#install)

    # macOS. see also https://pre-commit.com/#install
    brew install pre-commit

Create `.pre-commit-config.yaml`:

```
-   repo: local
    hooks:
    -   id: secretlint
        name: secretlint
        language: docker_image
        entry: secretlint/secretlint:latest secretlint
```

Example setup repository:

- https://github.com/azu/secretlint-pre-commit-example

#### Bash Script

Alternately you can save this script as `.git/hooks/pre-commit` and give it execute permission(`chmod +x .git/hooks/pre-commit`):

```bash
#!/bin/sh
FILES=$(git diff --cached --name-only --diff-filter=ACMR | sed 's| |\\ |g')
[ -z "$FILES" ] && exit 0

# Secretlint all selected files
echo "$FILES" | xargs ./node_modules/.bin/secretlint --no-glob
# If you using docker
# echo "$FILES" | xargs docker run -v `pwd`:`pwd` -w `pwd` --rm secretlint/secretlint secretlint
RET=$?
if [ $RET -eq 0 ] ;then
    exit 0
else
    exit 1
fi
```

### Pre-commit Hook globally

**Use Case:** If you want to check any project by secretlint, you can use global git hooks.

[Git 2.9+](https://github.blog/2016-06-13-git-2-9-has-been-released/) supports [`core.hooksPath`](https://git-scm.com/docs/githooks).
It allow to integrate secretlint globally.

We have created an example git hooks project using secretlint + Docker.

- [secretlint/git-hooks](https://github.com/secretlint/git-hooks)
    - Requirement: Docker

You can set up by following steps:

```shell script
# clone this repository
git clone https://github.com/secretlint/git-hooks git-hooks
cd git-hooks
# integrate secretlint to git hook globally
git config --global core.hooksPath $(pwd)/hooks
```

After setup of `core.hooksPath`, secretlint check any file before you commit it.  

For more details, see [secretlint/git-hooks](https://github.com/secretlint/git-hooks) project.

Node.js version can also be used for global git hook.
If you are interested in it, please see [@azu/git-hooks](https://github.com/azu/git-hooks).

### CI

#### GitHub Actions

If you already set secretlint [Using Node.js](#using-nodejs), you can run secretlint with your configuration on [GitHub Actions](https://github.co.jp/features/actions).

Put `.github/workflows/secretlint.yml` in your repository.

```yaml
name: Secretlint
on: [push, pull_request]
permissions:
  contents: read
jobs:
  test:
    name: "Secretlint"
    runs-on: ubuntu-latest
    steps:
      - name: checkout
        uses: actions/checkout@v3
      - name: setup Node.js
        uses: actions/setup-node@v3
        with:
          node-version: 22
      - name: Install
        run: npm ci
      - name: Lint with Secretlint
        run: npx secretlint "**/*"
```

##### `--format github` for Pull Request annotations

You can use `--format github` to show lint errors as annotations on Pull Request files.
This formatter outputs [GitHub Actions workflow commands](https://docs.github.com/en/actions/using-workflows/workflow-commands-for-github-actions) that display error annotations directly on the changed files in your Pull Request.

```yaml
      - name: Lint with Secretlint
        run: npx secretlint --format github "**/*"
```

This configuration integrates Pull Request review annotations.

![github-actions.png](./docs/assets/github-actions.png)

- Example Repository: https://github.com/secretlint/secretlint-github-actions-example
- Example Pull Request: https://github.com/secretlint/secretlint-github-actions-example/pull/1/files

If you want to only check diff files, please see following example:

```yaml
name: test-diff
on:
  push:
  pull_request:
jobs:
  test-diff:
    permissions:
      contents: read
    name: "Run secretlint to diff files"
    runs-on: ubuntu-latest
    steps:
      - name: checkout
        uses: actions/checkout@v4
        with:
          # fetch history to get all changed files on push or pull_request event
          fetch-depth: 0
      - name: Get changed files
        id: changed-files
        uses: tj-actions/changed-files@v44
        with:
          quotepath: "false"
      - name: setup Node ${{ matrix.node-version }}
        uses: actions/setup-node@v4
        with:
          node-version: 22
      - name: Show changed files
        run: echo "${{ steps.changed-files.outputs.all_changed_files }}"
      - name: Install
        if: steps.changed-files.outputs.any_changed == 'true'
        run: npm ci
      - name: Run secretlint
        if: steps.changed-files.outputs.any_changed == 'true'
        run: npx secretlint --no-glob ${{ steps.changed-files.outputs.all_changed_files }}
```

#### Mega-Linter

[Mega-Linter](https://nvuillam.github.io/mega-linter/) is a linters aggregator natively compliant with any CI tool, embedding [80+ linting apps](https://nvuillam.github.io/mega-linter/supported-linters/), including [**secretlint**](https://nvuillam.github.io/mega-linter/descriptors/credentials_secretlint/) by default.

You can [install](https://nvuillam.github.io/mega-linter/installation/) it on any repository project using the following command (Node.js must be installed previously)

```shell
npx mega-linter-runner --install
```

![megalinter-secretlint-failure.png](./docs/assets/megalinter-secretlint-failure.png)

### Browser

[Secretlint WebExtension](https://github.com/secretlint/webextension) works on your browser.

- Firefox: <https://addons.mozilla.org/ja/firefox/addon/secretlint/>
- Chrome: <https://chrome.google.com/webstore/detail/secretlint/hidpojbnemkajlnibhmeilpgoddkjjkf>

This web extension aims to find credentials that are included in your request/response.

![Secretlint WebExtension](https://raw.githubusercontent.com/secretlint/webextension/main/docs/screenshot.png)

Secretlint WebExtension integrates to DevTools in Chrome/Firefox.
This extension helps web developers to notice exposed credentials.

### macOS

[SecureClipboard](https://github.com/secretlint/secure-clipboard) is a macOS menu bar application that uses Secretlint to detect and mask secrets in your clipboard before they are pasted elsewhere.

### Others

#### SARIF format support

Please use [@secretlint/secretlint-formatter-sarif](./packages/@secretlint/secretlint-formatter-sarif).

```
npm install @secretlint/secretlint-formatter-sarif --dev
secretlint --format @secretlint/secretlint-formatter-sarif "**/*"
```

## Semantic Versioning Policy

Secretlint project follows [Semantic Versioning](https://semver.org/ "Semantic Versioning")([secretlint-rule-preset-canary](./docs/rules/preset-canary.md) is an exception).

- Patch release (intended to not break your lint build)
    - A bug fix to the CLI or core (including formatters).
    - Improvements to documentation.
    - Non-user-facing changes such as refactoring.
    - Re-releasing after a failed release (i.e., publishing a release that doesn't work for anyone).
- Minor release (might break your lint build)
    - A new option.
    - An existing rule is deprecated.
    - A new CLI capability is created.
    - New public API are added (new classes, new methods, new arguments to existing methods, etc.).
        - It might break TypeScript definitions
    - A new formatter is created.
- Major release (break your lint build)
    - A new option to an existing rule that results in secretlint reporting more errors by default.
    - An existing formatter is removed.
    - Add new default rule to rule preset.
    - Part of the public API is removed or changed in an incompatible way.

## Motivation

- [git-secrets](https://github.com/awslabs/git-secrets) is useful, but it is hard to setup per project.
	- Its main use-case is global installation
	- Secretlint wants to install for a project and customize setting per project.
- [repo-security-scanner](https://github.com/UKHomeOffice/repo-security-scanner), [Gitleaks](https://github.com/zricethezav/gitleaks) and [truffleHog](https://github.com/dxa4481/truffleHog) is good scan tools
	- Secretlint needs flexible customization that includes ignoring definitions, custom rules.
- [detect-secrets](https://github.com/Yelp/detect-secrets) is similar tools, but it adopts opt-out approach
    - Secretlint adopts opt-in approach  
    - We also need to custom rules by user
		- See [Bring-your own-plugins (BYOP), via --custom-plugins option by KevinHock · Pull Request #255 · Yelp/detect-secrets](https://github.com/Yelp/detect-secrets/pull/255)
- GitHub support [secret scanning](https://docs.github.com/en/code-security/secret-security/about-secret-scanning), but it only works after commit [~~push~~](https://docs.github.com/en/code-security/secret-scanning/push-protection-for-users)
    - Secretlint works on your local machine, Secretlint can prevent to commit

## Philosophy

- Reduce false-positive of linting
- Integration to developing workflow
- Empower Users to Contribute

### Opt-in instead of Opt-out

Secretlint adopt opt-in approach.

In our experience, linting tools that report various errors by default are difficult to use.
Opt-in approach helps to introduce Secretlint incrementally.

It will help to reduce false-positive by configuration.

### Rule as Documentation

We think a rule as a documentation.
So, Each rule should have reasonable documentation.

We need to describe why this file is error.
A rule that has no documentation is just opinionated.

Describe the reason of error and then it will lead to reduce false-positive error.

Also, Secretlint CLI support hyperlink in Terminal.
It means that you can jump to rule documentation from lint error message directly.

![clickable link in output](./docs/assets/docsUrl.png)

> Example on iTerm 2: Cmd + Click error's messageId and open [AWSSecretAccessKey](https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/aws.md#awssecretaccesskey) on your browser. 

If you want to know support terminal, please see [Hyperlinks in Terminal Emulators](https://gist.github.com/egmontkob/eb114294efbcd5adb1944c9f3cb5feda). 

Also, Welcome to Contribution about secretlint documentation!

### Why Node.js?

- Package Manager
	- Require package manager to realize flexible pluggable system
	- Node.js has npm and pnpm as package manager
	- Package manager help to install custom plugin/rule by user
- Exist Reference Implementation
	- Node.js already has pluggable linting tools like ESLint, textlint, stylelint etc
	- So Node.js users are familiar with pluggable linting tools
	- Previously, I created textlint with the same approach, so I am familiar with Node.js
- Users
    - JavaScript is a popular language
    - It empowers users to contribute
    - Users can create own rule by own hand

Of course, secretlint also support [Docker](https://hub.docker.com/r/secretlint/secretlint).

## Changelog

See [Releases page](https://github.com/secretlint/secretlint/releases).

## Contributing

Pull requests and stars are always welcome.

For bugs and feature requests, [please create an issue](https://github.com/secretlint/secretlint/issues).

See also, [CONTRIBUTING.md](./CONTRIBUTING.md) and [CODE_OF_CONDUCT.md](./CODE_OF_CONDUCT.md)

### Add New Rule

You can use `pnpm run gen:rule` command to create new rule.

```shell script
pnpm run gen:rule
```

For more details, please see [CONTRIBUTING.md](./CONTRIBUTING.md)

### Benchmark

Benchmark workflow is run on every commit.

- Benchmark: https://secretlint.github.io/secretlint/dev/bench/

## Author

- [github/azu](https://github.com/azu)
- [twitter/azu_re](https://twitter.com/azu_re)

## License

MIT © azu
