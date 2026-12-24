# Configuring Secretlint

## .secretlintrc file

`.secretlintrc.json` is configuration file on secretlint.
Also, secretlint support `.secretlintrc.{yml,yaml,js,cjs,ts}` file.

- `.secretlintrc.js` is CommonJS or ES Modules, following the `type` field of the nearest `package.json`
- `.secretlintrc.cjs` is CommonJS
- `.secretlintrc.ts` is TypeScript that Node.js can run by removing its types (`export default { rules: [...] }`)

JavaScript and TypeScript configuration files are loaded with `require()` of Node.js, so they can not use top-level `await`, also in the modules they import.

```json
{
  "rules": [
    {
      "id": "@secretlint/secretlint-rule-preset-recommend"
    }
  ]
}
```

The `id` property is the name of secretlint rule package.
For example, if you want to use `@secretlint/secretlint-rule-example`, please set `{ "id": "@secretlint/secretlint-rule-example" }` in `rules`.

Secretlint does not have built-in rule.
You want to add some rule, and You should **install** the package and **add** the rule to `.secretlintrc` file.

Each rule has common configuration patterns:

- `options`: Option definition for the rule. For more details, see each rule documentation
- `disabled`: If `disabled` is `true`, disable the rule
- `allowMessageIds`: `allowMessageIds` is an array of message id that you want to suppress error report
    - message id is defined in each rule and please see the rule documentation

### `options`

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


### `allowMessageIds`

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

## Ignoring Files

### `.secretlintignore`

Use `.secretlintignore` to leave files and directories out of linting.

Example:

```text
# Ignore files at any depth:
*.pem

# Ignore a directory next to this file, but not a directory of the same name below it:
/fixtures/

# Do not ignore a file that a rule above ignores:
!keep.pem
```

A `.secretlintignore` file has the same format as a [`.gitignore` file of Git](https://git-scm.com/docs/gitignore#_pattern_format):

- `*.pem` or `fixtures` (no `/`, or only a `/` at the end) matches at any depth below the file.
- A line with `/` at the start or in the middle, such as `/fixtures/` or `docs/draft.md`, is matched from the directory of the `.secretlintignore` file.
- A line that starts with `!` includes again a path that an earlier line ignores. A line that starts with `#` is a comment.
- Write `/` as the separator, also on Windows.

Secretlint reads `.secretlintignore` and `.gitignore` in the working directory and in every directory below it, like Git.
The rules of a file apply to its directory and below, and the rules of a deeper file are stronger.
Files in the directories above the working directory, or outside it, are not read.

Example: the project has these ignore files, and Secretlint runs in the project directory.

`.secretlintignore`:

```text
*.pem
/fixtures/
```

`docs/.secretlintignore`:

```text
!keep.pem
/api/
```

`.gitignore`:

```text
dist/
!key.pem
```

`secretlint "**/*"` gives these results:

| File | Result |
| --- | --- |
| `README.md` | Linted |
| `key.pem` | Ignored by `*.pem` in `.secretlintignore`. `!key.pem` in `.gitignore` does not include it again, because `!` works only within the same kind of ignore file |
| `dist/app.js` | Ignored by `dist/` in `.gitignore` |
| `fixtures/a.txt` | Ignored by `/fixtures/` in `.secretlintignore` |
| `docs/fixtures/b.txt` | Linted: `/fixtures/` is matched from the directory of `.secretlintignore`, so it is only the top `fixtures/` |
| `docs/key.pem` | Ignored by `*.pem` in `.secretlintignore` |
| `docs/keep.pem` | Linted: `!keep.pem` in `docs/.secretlintignore` includes it again |
| `docs/api/token.txt` | Ignored by `/api/` in `docs/.secretlintignore` (matched from `docs/`) |

To lint the files that `.gitignore` ignores, pass `--no-gitignore`.
A file that is ignored is not linted even if you give its path to Secretlint.

#### Ignoring by default

Secretlint always ignores these files and directories:

- `.git` and `node_modules` directories, at any depth. They are skipped also when a glob or a path goes outside the working directory, such as `../shared/**/*`, and a file in them is not linted even if you give its path
- The configuration files: `.secretlintrc`, and `.secretlintrc.json`, `.yaml`, `.yml`, `.js`, `.cjs`, and `.ts`
- `.secretlintignore` files

These are names, not rules: they are skipped wherever they are, also outside the working directory.
The rules of `.secretlintignore`, `.gitignore`, and `--secretlintignore` are not: they are matched from the directory of the ignore file (the working directory for `--secretlintignore`), and they do not reach a path outside the working directory.

### Using an Additional Ignore File

`--secretlintignore` gives one more ignore file, which is read in addition to the `.secretlintignore` and `.gitignore` files.
Its path and its rules are relative to the working directory, like [`core.excludesFile`](https://git-scm.com/docs/gitignore) of Git.

Example: `extra-ignore` has this line, in the project above.

```text
README.md
```

```sh
secretlint "**/*" --secretlintignore=extra-ignore
```

This lints the same files as `secretlint "**/*"` without `README.md`.

## Dummy values

The built-in rules do not report a value that has a long run of one character, such as `glpat-xxxxxxxxxxxxxxxxxxxx`, or a long sequence, such as `glpat-0123456789abcdefghij`.
So you can show the form of a key in documentation or an example without ignoring it.
The run or the sequence is 16 characters or more, without counting hyphens, and at least a quarter of the value.

A URL that has a user name or a password is still reported when the password is not a placeholder.
A pattern of [@secretlint/secretlint-rule-pattern](./rules/pattern.md) and a custom rule report such a value.

## Ignoring error by comments

[@secretlint/secretlint-rule-filter-comments](./rules/filter-comments.md) support ignoring comment like `secretlint-disable`.
It is a built-in rule, and the recommended preset includes it.

To use it without the preset, add it to `.secretlintrc.json`:

```json
{
  "rules": [
    {
      "id": "@secretlint/secretlint-rule-filter-comments"
    }
  ]
}
```

[@secretlint/secretlint-rule-preset-recommend](./rules/preset-recommend.md) includes [@secretlint/secretlint-rule-filter-comments](./rules/filter-comments.md).
If you have used [@secretlint/secretlint-rule-preset-recommend](./rules/preset-recommend.md), you not need to setup `@secretlint/secretlint-rule-filter-comments`.

```json
{
  "rules": [
    {
      "id": "@secretlint/secretlint-rule-preset-recommend"
    }
  ]
}
```

### `secretlint-disable` directives

- `secretlint-disable` disable
- `secretlint-enable`: enable again
- `secretlint-disable-line`: ignore current line
- `secretlint-disable-next-line`: ignore next line

###  `secretlint-disable` examples

To temporarily disable rule warnings in your file, use block comments in the following format:

You can replace `//` with any characters like `#` or `/*` etc...
`@secretlint/secretlint-rule-filter-comments` only look up `/(?<type>secretlint-(?:disable-next-line|disable-line|disable|enable))(?<options>.*)/g` pattern.

```
// secretlint-disable

THIS IS IGNORED SECRET

// secretlint-enable

THIS WILL REPORTED SECRET
```

You can also disable or enable warnings for specific rules:

```js
/* secretlint-disable @secretlint/secretlint-rule-github */
const TOKEN = "ghs-<github token>";

/* secretlint-enable @secretlint/secretlint-rule-github */
```

To disable rule warnings in an entire file, put a `/* secretlint-disable */` block comment at the top of the file.
Of course, you can use [.secretlintignore](https://github.com/secretlint/secretlint/blob/master/docs/configuration.md#secretlintignore) instead of it.

```
// secretlint-disable

.... all ignored ....
```

You can also disable or enable specific rules for an entire file:

```
// secretlint-disable @secretlint/secretlint-rule-github

GITHUB TOKEN WILL NOT DETECT!
```

To disable all rules on a specific line using `secretlint-disable-line`:

```
THIS IS SECRET BUT IT WILL BE IGNORED // secretlint-disable-line
```

To disable all rules on a next line using `secretlint-disable-nextline`:

```
// secretlint-disable-next-line
THIS IS SECRET BUT IT WILL BE IGNORED
```

All disable/enable syntax can include comment using `-- comment`.

```
// secretlint-disable @secretlint/secretlint-rule-github -- disable github rule
```
