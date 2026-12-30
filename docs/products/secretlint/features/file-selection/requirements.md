# File selection

[日本語](requirements.ja.md)

## About this document

File selection chooses the files that Secretlint lints from the paths and globs that the user gives, and leaves out the files that the user or Secretlint excludes with ignore rules.
The parent Product is [Secretlint](../../product.md).

This document is written for the parts of the feature that changes needed: the syntax of the globs that the user gives, which files are ignored, and what an ignore rule means.

The behavior of ignore rules follows two development principles of the Product: "Reduce false positives" and "Ignore rules mean the same as in Git". A case that is not written in this document is decided from them too. Today the two differ in one point, the case of letters.

The syntax of the globs follows a rule of its own, written in [The reference of the syntax](#the-reference-of-the-syntax): it is the syntax of Node.js, and each difference from it has a reason that is written here.

### Scope

- The syntax of the globs that the user gives as the files to lint, and how an argument is read as a path or a glob
- The sources of ignore rules: the built-in rules, `.secretlintignore`, the ignore file given by `--secretlintignore`, and `.gitignore` files
- The meaning of an ignore rule
- The case of letters in ignore rules
- Symbolic links

### Out of scope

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

Scenario: When a glob is valid for Node.js, it chooses the files that Node.js matches, and dotfiles

- Given: A repository, and a glob that `path.matchesGlob()` of Node.js accepts.
- When: The developer runs `secretlint` with the glob.
- Then: A file whose path has no name that starts with `.` is linted if and only if `path.matchesGlob()` of Node.js on Linux matches its path.

Scenario: When a glob has only wildcards, dotfiles are linted too

- Given: A repository has `.env`, `.github/workflows/ci.yml`, and `src/a.js`.
- When: The developer runs `secretlint "**/*"`.
- Then: All three files are linted.

Scenario: When a path with glob characters is given with `--no-glob`, it is linted as a path

- Given: A repository has `app/[param]/page.tsx`.
- When: The developer runs `secretlint --no-glob "app/[param]/page.tsx"`.
- Then: `app/[param]/page.tsx` is linted.

Scenario: When a file has the name of a glob, the glob still chooses all files that it matches

- Given: A repository has a directory `**` with a file `*`, and `src/secret.js`.
- When: The developer runs `secretlint "**/*"`.
- Then: `src/secret.js` and the file `*` are linted.

Scenario: When a path with glob characters is given without `--no-glob` and no file matches, the error names `--no-glob`

- Given: A repository has `app/[param]/page.tsx`, and no file matches the glob `app/[param]/page.tsx`.
- When: The developer runs `secretlint "app/[param]/page.tsx"`.
- Then: The command fails, and the message says that the argument is an existing path that is read as a glob, and names `--no-glob`.

Scenario: When a file has a long name, the match of a glob does not take long

- Given: A repository has a file whose name is 200 characters of `a`, and the developer gives the glob `*a*a*a*a*a*b`.
- When: The developer runs `secretlint "*a*a*a*a*a*b"`.
- Then: The command ends in about the same time as with `*b`.

Scenario: When a glob is over a limit, the command fails with the reason

- Given: The glob `{1..100000}.txt`, whose braces expand to 100,000 patterns.
- When: The developer runs `secretlint "{1..100000}.txt"`.
- Then: The command fails, and the error names the glob and says that its braces expand to more than 1024 patterns.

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

Scenario: When a glob starts outside the working directory, the ignore files there are not read

- Given: The working directory is `app/`, `shared/.gitignore` beside it has the rule `*.md`, and `shared/a.md` exists.
- When: The developer runs `secretlint "../shared/**/*.md"` in `app/`.
- Then: `shared/a.md` is linted, as it is with `secretlint ../shared/a.md`.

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

Scenario: When a glob goes outside the working directory, `node_modules` there is skipped

- Given: The working directory is `app/`, and `shared/src/a.js` and `shared/node_modules/pkg/index.js` exist beside it.
- When: The developer runs `secretlint "../shared/**/*"` in `app/`.
- Then: `shared/src/a.js` is linted, and `shared/node_modules/pkg/index.js` is not.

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

##### Path or glob

Each argument is read in this order:

1. With `--no-glob`, every argument is a path.
2. An argument that starts with `!` is an exclusion.
3. An argument with a glob character (`*`, `?`, `[`, `]`, `{`, `}`, or `(` after `@`, `+`, or `!`) is a glob.
4. Any other argument is a path. A directory chooses all files in it.

Only the text of an argument decides, never the files that exist. The names of the files can come from someone else than the person who runs the command, such as the writer of a pull request. If an existing path were read as a path first, a file with the name of a glob (a file `*` in a directory `**`) would make `secretlint "**/*"` lint that file only, and the secrets in all other files would not be found. So `[abc].ts` is a glob also when a file `[abc].ts` exists, and it does not match that file. The syntax of a glob has no way to write "these characters are a name": `--no-glob` is the way to give such a path. When no file is found and an argument that was read as a glob is an existing path, the error says so and names `--no-glob`.

An argument is a path as on any command line: a relative one is from the working directory, and one that starts with `/` (or `C:/`) is from the root of the file system, so `/*.md` chooses the `.md` files in `/`. A leading `/` of an ignore rule means something else: it anchors the rule to the directory of its ignore file, as in Git (see [Ignore files by rules](#ignore-files-by-rules)). An argument is typed into a shell, and an ignore rule is a line of a `.gitignore`, so each follows the meaning of its own place.

##### The reference of the syntax

The syntax of a glob is the one of `path.matchesGlob()` of Node.js.

No standard defines the glob syntax that tools use: POSIX defines only `*`, `?`, and `[...]`, and each shell and library adds its own. A syntax of Secretlint's own would be one more that users have to learn, and a library that Secretlint does not use would be a reference that can change without a reason for Secretlint.
Node.js is what Secretlint runs on, its documentation describes the syntax, and a user can try a glob with `node -e`. So the rule is:

- A glob means what it means for `path.matchesGlob()` of Node.js.
- A difference needs a reason that comes from what Secretlint is for, and it is listed in [Differences from Node.js](#differences-from-nodejs).

Decided by the maintainer. Before, Secretlint followed picomatch, the library that it used.

The syntax, as Node.js defines it:

- `\` is a path separator, on every platform. There is no escape character.
- `{a,b}` is expanded to each member, and `{1..3}` and `{a..c}` to each member of the sequence, before anything else is read.
- A glob is split at `/`. `**` as a whole segment matches any number of directories, including none. At the end of a glob it needs one name or more, so `src/**` does not match `src`.
- In a segment, `*` matches any characters, `?` one character, and `[...]` one character of a class, with ranges, negation by `!` or `^`, and named classes such as `[:digit:]`.
- `@(a|b)`, `?(a|b)`, `*(a|b)`, `+(a|b)`, and `!(a|b)` match one, none or one, any number, one or more, or none of the alternatives.
- What is not this syntax is the characters themselves: `(` without one of `@?*+!` before it, braces without `,` or a sequence, and syntax that is not closed.

A glob that starts with `!` leaves out the files that the rest of it matches. This is not a part of the syntax of Node.js: Secretlint reads the `!` before the glob.

The README of `@secretlint/walker` describes the syntax in full, in Secretlint's own words and with examples. The README of Secretlint has the part that a user of the command needs.

##### Differences from Node.js

- **Names that start with `.` are matched.** For Node.js, `*`, `?`, `[...]`, and `**` do not match a name that starts with `.`, as in a shell, and Node.js has no option to change it. For Secretlint they match, so `**/*` chooses `.env` and the files in `.github/`. A secret is often in such a file, and a linter of secrets that skips them by default would miss what it is for. The files that should be left out are left out by the ignore rules.
- **The case of letters is not ignored.** Node.js ignores it on Windows and macOS. Secretlint does not ignore it on any platform, so a glob chooses the same files on the machine of a developer and in CI. (For ignore rules the case is ignored on every platform, for the principle "Reduce false positives".)
- **A glob over a limit is an error.** See [Limits](#limits).

`@secretlint/walker` has the first difference as an option (`dot`), whose default is what Node.js does, and Secretlint turns it on. So another tool can use the walker with the syntax of Node.js as it is.

##### Globs have braces, ignore rules do not

A glob on the command line is written side by side with other arguments on one line, so braces are a short form that saves repeating the rest of the pattern (`**/*.{js,ts}`).
An ignore file has one rule on each line, so it does not need braces, and Git does not support them. Ignore rules keep the meaning of Git (the principle "Ignore rules mean the same as in Git"), so they have no braces.
The two syntaxes are matched separately, and a change to one does not change the other. Decided by the maintainer.

##### Limits

The time of a match grows only in proportion to the length of the path, for any glob (see [Security considerations](#security-considerations)). A glob is also limited in what it can make Secretlint build:

- The length of a glob: 4096 characters
- The patterns that the braces of a glob expand to: 1024
- The depth of braces in braces, and of `(...)` in `(...)`
- The number of `!(...)` in a segment, and the size of what the glob is compiled into

The values are large enough for a glob that a person writes, and small enough that reading a glob at a limit takes a fraction of a second.

#### Exceptional behavior

##### A glob over a limit

The command fails, and the error names the glob and the limit. The error of the API has a code for each limit, so a program does not depend on the text of the message. The glob is not cut and not skipped: linting fewer files than the developer asked for, without a sign, could hide a secret.

##### A glob that is not complete

A `[`, `{`, or `(` that is not closed is the characters themselves, as for Node.js.

##### A glob for which Node.js throws

Node.js throws a `SyntaxError` for a few globs, such as a named class next to `-` (`[[:alpha:]-]`). Secretlint reads them by the rules of the syntax and does not fail.

### Do not follow symbolic links

**Overview:** The target of a symbolic link is not linted.

**Input:** The paths and globs of the user, and the symbolic links in the directories.

**Output:** The files to lint, none of which is reached through a symbolic link below the working directory.

#### Applicable conditions

A symbolic link in a project can point outside the project, for example to the home directory. A file reached through it is not a file of the project, so a report on it is a false positive, and reading it is not what the developer asked for.

The rule is the same wherever the link comes from:

- A link found in a directory, as with `secretlint "**/*"`: it is skipped, a link to a file and a link to a directory alike.
- A link written as a path, as with `secretlint link`: its target is not linted.
- A path below a link, as with `secretlint link/file.txt`: the file is not linted.
- A link at the start of a glob, as with `secretlint "link/**/*"`: nothing below the link is linted. With `{link,src}/**/*`, only `src` is searched.
- An ignore file (`.gitignore` or `.secretlintignore`) that is a link: it is not read, as in Git. A file gets the same result when it is found by a glob and when its path is given.

To lint the target, the developer passes its real path or runs the command in that directory.

The working directory and the directories above it are not checked: the developer chose that place. A path outside the working directory, such as `../other/file.txt`, is checked only itself.

#### Exceptional behavior

##### Only symbolic links match

When the arguments find only symbolic links, the command does not fail with "no file found": the links exist, and they are left out on purpose. No file is linted.

##### A path below a symbolic link

A path below a link, such as `link/file.txt`, finds nothing, so the command fails as for a path that does not exist.

### Ignore files by rules

**Overview:** A file that an ignore rule matches is not linted.

**Input:** The files found from the paths and globs of the user, and the ignore rules.

**Output:** The files to lint.

#### Applicable conditions

##### The sources of ignore rules

- **Built-in rules:** directories named `.git` or `node_modules`, and files named like the configuration files of Secretlint (`.secretlintrc` and its `.json`, `.yaml`, `.yml`, `.js`, `.cjs`, and `.ts` forms) or `.secretlintignore`. They are always ignored, wherever they are (see below).
- **`.secretlintignore`:** Read in every directory, like `.gitignore`.
- **The file given by `--secretlintignore`:** Read in addition to the other ignore files. A relative path is resolved from the working directory, and the rules are matched from the working directory, like the file of `core.excludesFile` in Git. The API (`runSecretLint()` and `searchFiles()` with `ignoreFilePath`) works the same.
- **`.gitignore`:** Used by default. `--no-gitignore` turns it off.

`.secretlintignore` and `.gitignore` can be in any directory. Their rules are matched from that directory and apply to that directory and the directories below it: `/dist` in `src/.gitignore` is `src/dist`.
Ignore files in the directories above the working directory are not read, even in a Git repository whose root is above it. Decided by the maintainer.
Ignore files in the directories outside the working directory, such as `../shared/` that a glob `../shared/**` walks, are not read either, so a glob selects the same files as their paths. Decided by the maintainer.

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
To lint the files that `.gitignore` ignores, the developer turns off `.gitignore` with `--no-gitignore`. Decided by the maintainer.

The rules of the file given by `--secretlintignore` are matched from the working directory, as if the file were in the working directory: `/dist` is `<working directory>/dist`, and they do not reach a path outside the working directory.
The built-in rules are names, not rules from the working directory: a directory named `.git` or `node_modules` is skipped wherever it is, also outside the working directory (`secretlint "../shared/**/*"` skips `../shared/node_modules`), and a path given directly in such a directory is not linted. A file with one of the built-in file names is skipped in the same way, also when its path is given. A name is a whole name, not a pattern: `.secretlintignore.bak` is linted. The working directory and the directories above it are not checked, so the command can run inside `node_modules/some-package`. These names say what a directory is, not where it is, and a rule from the working directory does not reach a directory outside it. There is no option to lint them: a dependency or the inside of a Git repository is not a file of the project, and other tools such as Ruff and Biome skip them by name too.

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

A repository can have files whose names are chosen by someone whom the user does not trust, and a glob can come from a configuration that someone else wrote. Neither a name nor a glob must make the command hang or run out of memory:

- The time of a match grows at most in proportion to the length of the path, for any glob and any path. A glob is not converted into a regular expression of JavaScript, whose matching can take a time that grows exponentially with the length of a name (ReDoS).
- The time and the memory of reading a glob are limited by the [Limits](#limits).

A symbolic link can be written by someone whom the user does not trust, and it can point at any file that the user can read. Its target is never read, also when an argument names the link, so a link in a repository can not make the command print a part of a file outside the repository.

An ignore file can be written by someone whom the user does not trust, for example in a pull request. A rule in it can exclude files, but it must not make the command hang.

A file that is ignored is not linted, so a secret in it is not reported. An ignore rule that is too wide hides secrets. Files that Git ignores are not committed, so a secret in them does not reach the repository by a commit.

## Open questions

- **Other ignore files of Git:** Git also reads `.git/info/exclude` and the file of `core.excludesFile`. Secretlint does not read them. Whether it should is not decided. Until then they are not read. Decided by the maintainer.
