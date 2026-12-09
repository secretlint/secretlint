# File selection

[日本語](requirements.ja.md)

## About this document

File selection chooses the files that Secretlint lints from the paths and globs that the user gives, and leaves out the files that the user or Secretlint excludes with ignore rules.
The parent Product is [Secretlint](../../product.md).

This document is written for the parts of the feature that changes needed: the syntax of the globs that the user gives, which files are ignored, and what an ignore rule means.

The behavior of ignore rules follows two development principles of the Product: "Reduce false positives" and "Ignore rules mean the same as in Git". A case that is not written in this document is decided from them too. Today the two differ in one point, the case of letters.

### Scope

- The syntax of the globs that the user gives as the files to lint
- The sources of ignore rules: the built-in rules, `.secretlintignore`, the ignore file given by `--secretlintignore`, and `.gitignore` files
- The meaning of an ignore rule
- The case of letters in ignore rules

### Out of scope

- Symbolic links. They are not written yet.
- The content type of a chosen file, and the lint of it. They belong to [Secret scanning](../secret-scanning/requirements.md).
- Suppressing a report inside a file that is linted. It belongs to the features "Ignoring by comment" and [Configuration loading](../config-loading/requirements.md).

## User stories

### Choose files with a short glob

As a developer, I want to choose several kinds of files with one glob on the command line, so that I do not repeat the rest of the pattern for each kind.

**Acceptance criteria:**

Scenario: When a glob has braces, each alternative is matched

- Given: A repository has `src/a.js`, `src/b.ts`, and `src/c.css`.
- When: The developer runs `secretlint "src/**/*.{js,ts}"`.
- Then: `src/a.js` and `src/b.ts` are linted, and `src/c.css` is not.

Scenario: When a glob was accepted by Secretlint 14.1.0, it chooses the same files

- Given: A repository, and a glob that the documented syntax covers and that has no case listed in [Differences from picomatch](#differences-from-picomatch).
- When: The developer runs `secretlint` with the glob.
- Then: The linted files are the same as with Secretlint 14.1.0.

Scenario: When a file has a long name, the match of a glob does not take long

- Given: A repository has a file whose name is 200 characters of `a`, and the developer gives the glob `*a*a*a*a*a*b`.
- When: The developer runs `secretlint "*a*a*a*a*a*b"`.
- Then: The command ends in about the same time as with `*b`.

### Leave out the files that Git ignores

As a developer, I want Secretlint to leave out the files that Git ignores so that build output and local files are not reported, without writing the rules again for Secretlint.

**Acceptance criteria:**

Scenario: When a `.gitignore` rule ignores a file, the file is not linted

- Given: A repository has a `.gitignore` with the rule `dist/`, and `dist/app.js` has a secret.
- When: The developer runs `secretlint "**/*"`.
- Then: `dist/app.js` is not linted, and the result has no message for it.

Scenario: When a `.gitignore` in a subdirectory has a rule, it applies to that directory

- Given: `packages/a/.gitignore` has the rule `*.log`, and both `packages/a/debug.log` and `packages/b/debug.log` exist.
- When: The developer runs `secretlint "**/*"`.
- Then: `packages/a/debug.log` is not linted, and `packages/b/debug.log` is linted.

Scenario: When Git and Secretlint read the same `.gitignore`, they ignore the same files

- Given: A repository has `.gitignore` files with any rules that Git accepts, and the names of the files do not differ from the rules only in the case of letters.
- When: The developer runs `secretlint "**/*"`.
- Then: The linted files are the files that Git does not ignore, except the files that the built-in rules and `.secretlintignore` ignore.

Scenario: When the developer turns off `.gitignore`, the ignored files are linted

- Given: A repository has a `.gitignore` with the rule `dist/`, and `dist/app.js` has a secret.
- When: The developer runs `secretlint --no-gitignore "dist/**/*"`.
- Then: `dist/app.js` is linted.

### Leave out files only for Secretlint

As a developer, I want to list files in `.secretlintignore` so that files that are committed, such as test fixtures, are not reported.

**Acceptance criteria:**

Scenario: When a `.secretlintignore` rule ignores a file, the file is not linted

- Given: `.secretlintignore` has the rule `test/fixtures/`, and a file in the directory has a secret.
- When: The developer runs `secretlint "**/*"`.
- Then: The file is not linted.

Scenario: When a rule differs from the name of a file only in the case of letters, the file is ignored on every OS

- Given: `.secretlintignore` has the rule `Fixtures/`, and the directory on the disk is `fixtures/`.
- When: The developer runs `secretlint "**/*"` on Linux, macOS, or Windows.
- Then: The files in `fixtures/` are not linted on any of them.

### Add one ignore file that the developer gives

As a developer, I want to give one more ignore file with `--secretlintignore` so that the rules of a shared ignore file outside the project, or of one in another directory of the project, leave out files in addition to `.secretlintignore`.

**Acceptance criteria:**

Scenario: When the developer gives an absolute path, the rules of that file are used from the working directory

- Given: `/shared/ignore` has the rule `test/fixtures/`, and `test/fixtures/key.pem` in the working directory has a secret.
- When: The developer runs `secretlint "**/*" --secretlintignore=/shared/ignore`.
- Then: `test/fixtures/key.pem` is not linted.

Scenario: When the developer gives a relative path with a directory, it is found from the working directory

- Given: `config/ignore` has the rule `dist/`, and `dist/app.js` has a secret.
- When: The developer runs `secretlint "**/*" --secretlintignore=config/ignore`.
- Then: `dist/app.js` is not linted.

Scenario: When the developer gives a file, the `.secretlintignore` files of the project are still read

- Given: `.secretlintignore` has the rule `a.txt`, `sub/.secretlintignore` has the rule `c.txt`, and `config/ignore` has the rule `b.txt`.
- When: The developer runs `secretlint "**/*" --secretlintignore=config/ignore`.
- Then: None of `a.txt`, `b.txt`, and `sub/c.txt` is linted.

Scenario: When the given file does not exist, a warning is shown and no file is ignored by it

- Given: `missing-ignore` does not exist in the working directory.
- When: The developer runs `secretlint "**/*" --secretlintignore=missing-ignore`.
- Then: A warning that names the file is written to the standard error, and the files are linted as if the option was not given.

Scenario: When a `.secretlintignore` has `!` for a path that the given file ignores, the path is still ignored

- Given: `config/ignore` has the rule `ignored.txt`, and `sub/.secretlintignore` has the rule `!ignored.txt`.
- When: The developer runs `secretlint "**/*" --secretlintignore=config/ignore`.
- Then: Neither `ignored.txt` nor `sub/ignored.txt` is linted.

Scenario: When the developer gives `.gitignore`, a nested `.gitignore` can not include again what it ignores

- Given: The working directory is the root of a Git repository, `.gitignore` has the rule `*.log`, and `sub/.gitignore` has the rule `!b.log`.
- When: The developer runs `secretlint "**/*" --secretlintignore=.gitignore`.
- Then: `sub/b.log` is not linted. Without the option, it is linted, as in Git.

Scenario: When the command runs in a subdirectory, the ignore files above it are not read

- Given: The root of a Git repository has a `.gitignore` with the rule `*.log`, and `sub/debug.log` exists.
- When: The developer runs `secretlint "**/*"` in `sub/`.
- Then: `debug.log` is linted.

### Combine the ignore files

As a developer, I want a file to be left out when any of the ignore files leaves it out, so that a `!` rule written for Git does not make Secretlint report the files that I left out for Secretlint.

**Acceptance criteria:**

Scenario: When a `.gitignore` has `!` for a path that `.secretlintignore` ignores, the path is still ignored

- Given: `.secretlintignore` has the rule `a.txt`, and `.gitignore` has the rules `*.txt` and `!a.txt`.
- When: The developer runs `secretlint "**/*"`.
- Then: `a.txt` is not linted.

Scenario: When a `.gitignore` has `!` for a directory that a built-in rule ignores, the directory is still ignored

- Given: `.gitignore` has the rule `!node_modules`, and `node_modules/pkg/index.js` exists.
- When: The developer runs `secretlint "**/*"`.
- Then: `node_modules/pkg/index.js` is not linted.

Scenario: When the developer wants to lint the files that `.gitignore` ignores, the developer turns off `.gitignore`

- Given: `.gitignore` has the rule `dist/`, and `dist/app.js` has a secret.
- When: The developer runs `secretlint --no-gitignore "**/*"`.
- Then: `dist/app.js` is linted.

## KPIs

None for this part of the feature.

## Functional requirements

### Choose files by globs

**Overview:** The files whose paths match a glob that the user gives are linted, except the ones that ignore rules leave out.

**Input:** The globs and paths on the command line, or `filePathOrGlobList` of the API.

**Output:** The files to lint.

#### Applicable conditions

##### The syntax

The syntax is the one that Secretlint accepted before this change, when it used picomatch with `{ dot: true }`, so that the globs of the users choose the same files (the principle "Semantic Versioning"):

- `*` and `?` match characters except `/`, and `**` as a whole segment matches any number of directories, including none.
- `[...]` matches one character of a class, with ranges, negation by `!` or `^`, and POSIX classes such as `[:digit:]`. A class without a range or other characters that are special in a regular expression, such as `[param]`, also matches its text, so a glob can name a route directory such as `[param]`.
- `{a,b}` matches one of the alternatives, and the alternatives can have wildcards and braces. `{1..3}` and `{a..c}` match the members of a range.
- `@(a|b)`, `?(a|b)`, `*(a|b)`, `+(a|b)`, and `!(a|b)` are the extglobs of Bash.
- The wildcards match a name that starts with `.`, so `**/*` matches every file.
- A glob that starts with `!` leaves out the files that the rest of it matches.
- The case of letters is not ignored.

The README describes the syntax in Secretlint's own words, with examples, so that users do not need the documentation of a library that Secretlint does not use.

##### Globs have braces, ignore rules do not

A glob on the command line is written side by side with other arguments on one line, so braces are a short form that saves repeating the rest of the pattern (`**/*.{js,ts}`).
An ignore file has one rule on each line, so it does not need braces, and Git does not support them. Ignore rules keep the meaning of Git (the principle "Ignore rules mean the same as in Git"), so they have no braces.
The two syntaxes are matched separately, and a change to one does not change the other. Decided by the maintainer (2026-12-09).

##### Differences from picomatch

picomatch reads some patterns as regular expressions, and the results of such patterns were not what the syntax means.
For them, Secretlint follows Bash:

- `[!a]` matches a character other than `a`. picomatch matched `!` or `a`.
- A range of more than one character, such as `{1..10}` or `{01..03}`, matches its members. picomatch matched one character of a class (`[1-10]`), or the text itself.
- `!(a)` matches any name except `a`. In the middle of a pattern, picomatch tested only the start of the name.
- `(` and `)` without one of `@?*+!` before them match themselves, so a glob can name a route group of Next.js such as `app/(group)/**/*`. picomatch read them as a group of a regular expression.

picomatch also gives results that depend on the way it builds a regular expression in a few other cases, such as `?` just after an extglob (`@(a|b)?` matched `a`), `**` just before or after an extglob other than `@(`, and three or more `*` in a row. They are not kept.

#### Exceptional behavior

##### A glob that is not complete

A `[` or `{` that is not closed, and a brace without `,` or a range (`{a}`), match themselves.
A range of more than 10,000 members matches itself.

##### A path that exists

A path that exists on the disk is linted as it is, even when its name has glob characters such as `[` or `(`. `--no-glob` treats every argument as a path.

### Ignore files by rules

**Overview:** A file that an ignore rule matches is not linted.

**Input:** The files found from the paths and globs of the user, and the ignore rules.

**Output:** The files to lint.

#### Applicable conditions

##### The sources of ignore rules

- **Built-in rules:** `.git` and `node_modules` directories, the configuration files of Secretlint (`.secretlintrc` and its `.json`, `.yaml`, `.yml`, and `.js` forms), and files whose names start with `.secretlintignore`. They are always ignored.
- **`.secretlintignore`:** Read in every directory, like `.gitignore`.
- **The file given by `--secretlintignore`:** Read in addition to the other ignore files. A relative path is resolved from the working directory, and the rules are matched from the working directory, like the file of `core.excludesFile` in Git. The API (`runSecretLint()` and `searchFiles()` with `ignoreFilePath`) works the same.
- **`.gitignore`:** Used by default. `--no-gitignore` turns it off.

`.secretlintignore` and `.gitignore` can be in any directory. Their rules apply to that directory and the directories below it.
Ignore files in the directories above the working directory are not read, even in a Git repository whose root is above it. Decided by the maintainer (2026-11-15).

##### The meaning of a rule

A rule means what the same rule means in a `.gitignore` of Git (the principle "Ignore rules mean the same as in Git"). This includes:

- The last rule that matches a path decides, and a rule that starts with `!` includes the path again.
- A rule in a deeper directory is stronger than a rule in a directory above it.
- A file in an ignored directory is ignored, and a rule can not include it again.
- A rule that Git does not accept, such as an unclosed `[`, matches nothing.

##### Combining the sources

The four sources (the built-in rules, the `.secretlintignore` files, the `.gitignore` files, and the file given by `--secretlintignore`) are not ordered. Each source decides by itself with the meaning above, and a path is ignored if any source ignores it.
So a rule that starts with `!` includes a path again only for its own source: `!` in a `.gitignore` does not include a path that `.secretlintignore`, the given file, or a built-in rule ignores.
This leaves out every file that one of the sources leaves out (the principle "Reduce false positives"). A `!` in `.gitignore` is written so that Git tracks a file, not so that Secretlint lints it.
To lint the files that `.gitignore` ignores, the developer turns off `.gitignore` with `--no-gitignore`. Decided by the maintainer (2026-11-15).

The built-in rules and the given file are matched from the working directory.

##### The case of letters

A rule matches a name without regard to the case of the letters A to Z, on every OS.

Git decides it by the file system of the repository: on macOS and Windows a rule usually matches without regard to case, and on Linux it does not.
So a rule whose case differs from the name of a file ignores the file on the machine of one developer and not in CI.
Matching without regard to case ignores every file that the other way ignores (the principle "Reduce false positives"), and it gives the same files on every OS.
A user who wants to lint a file whose name differs from an ignored name only in case can not do it with ignore rules. This is accepted.

#### Exceptional behavior

##### An ignore file can not be read

When a `.secretlintignore` or `.gitignore` does not exist or can not be read because of its permission, it is treated as an empty file, and the command continues.

When the file given by `--secretlintignore` does not exist, a warning that names the file is written to the standard error, the file is treated as an empty file, and the command continues. The developer named the file, so it is not skipped silently. When it exists but can not be read, the command fails, because linting without the rules that the developer gave would report the files that the developer meant to leave out.

##### All files are ignored

When the paths and globs match files but all of them are ignored, the command does not fail because no file was found.

## Data requirements

### Required data

- **Ignore rule:** A line of an ignore file, or a built-in rule, and the directory it applies to.

### Relationships

A directory has the rules of its own ignore files and of the directories above it.

### Personal information

None.

## External service dependencies

None. Git is not run: Secretlint reads the ignore files itself, so it works where Git is not installed and in a directory that is not a Git repository.

## Security considerations

A repository can have files whose names are chosen by someone whom the user does not trust. The match of a glob must not take a long time for any name, so the time of a match grows only in proportion to the length of the path for a glob.

An ignore file can be written by someone whom the user does not trust, for example in a pull request. A rule in it can exclude files, but it must not make the command hang.

A file that is ignored is not linted, so a secret in it is not reported. An ignore rule that is too wide hides secrets. Files that Git ignores are not committed, so a secret in them does not reach the repository by a commit.

## Open questions

- **Other ignore files of Git:** Git also reads `.git/info/exclude` and the file of `core.excludesFile`. Secretlint does not read them. Whether it should is not decided. Until then they are not read. Decided by the maintainer.
