# File selection design

[日本語](design.ja.md)

## About this document

This document describes how the globs of the user and the ignore rules of [File selection](requirements.md) are matched.
The parent Product is [Secretlint](../../product.md).
Like the Requirements, it covers only the globs and the ignore rules.

### Audience

People and agents who change how files are found and ignored.

### Prerequisites

The format of `.gitignore` in the [Git manual](https://git-scm.com/docs/gitignore).

### Outside this document

The lint of the chosen files.

## Implementation approach

`searchFiles()` and `searchFilesIterable()` of the `secretlint` package call `@secretlint/walker` with `skipDirectoryNames: [".git", "node_modules"]`, `skipFileNames` (the names of the configuration files and `.secretlintignore`), the names of the ignore files, the rules of the file given by `--secretlintignore` as `ignoreRules`, and `ignoreCase: true`.
The command uses `searchFilesIterable()`, which returns the files while the walk finds them, so that the lint can start before the walk ends (see [Secret scanning](../secret-scanning/requirements.md#starting-before-all-files-are-found)). `searchFiles()` collects them into one list.
`skipDirectoryNames` and `skipFileNames` are checked by name with one lookup in a `Set`: the walk does not enter a directory with one of the names and does not select a file with one of the names, and a group of patterns, or a path given directly, is dropped when a directory on its path from `cwd` (without `..`) has one, or when the file has one. They are separate options from `ignoreRules`, whose rules keep the meaning of a `.gitignore` and are matched from `cwd`.

### An argument is a path or a glob

`groupPatterns()` of the walker decides it for each entry of `patterns`, in the order of the Requirements, from the text of the entry only: `noGlob`, then a `!` at the start, then a glob character (`*`, `?`, `[`, `]`, `{`, `}`, or `(` after one of `@+!`). It does not look at the file system, so a file can not change how an entry is read. It is decided for the whole entry, before the entry is split: an entry that starts with `!` is an exclusion, so the `!` of `src/!(main).ts` is not one.
When the CLI finds no file, `findPathsReadAsGlobs()` of `search.ts` looks for the arguments that were read as globs and are existing paths (`lstatSync()`), and the error names them and `--no-glob`. This is only for the message: it does not select a file.

The walker splits a glob into the directory to walk, which is the segments before the first one with a glob character, and the rest. For an absolute glob, the root of the file system stays in the directory to walk, so `/*.md` walks `/` and `C:/*.md` walks `C:/`. The directory is read after `..` is removed with the segment before it, as Node.js does before it matches, so `docs/*/../**/*.md` walks `docs` with `**/*.md`. The rest is compiled by `compileGlobPattern()` of `glob-pattern.ts` and tested against the path of each file from that directory.
Braces are expanded before the split when the patterns that they expand to start in different directories: `{src,test}/**/*.ts` walks only `src` and `test`, and `src/{../test,lib}/**` selects files of `test` as for Node.js. When they start in the same directory, the glob is compiled as one pattern, which is one automaton.
An exclusion is compiled without the `!` and tested against the path from the working directory, so it applies to every directory that is walked, and to a path that is given directly.
Every glob is compiled, also when a directory in the arguments already selects the same files, so a glob over a limit is always an error.

### A symbolic link named in an argument is checked before the walk

The walker has the option `followSymlinks`, and the CLI passes `false`. The walk reads a directory with the types of its entries, so a link found there costs nothing to skip. A path named in an argument, and the directory at the start of a glob, are not found by the walk, so `walkSync()` checks them first: it calls `lstat` on each name from the working directory down to the path. When one of them is a link, the path or the glob finds nothing. This costs one `lstat` for each directory level of each argument, not for each file.

The search that tells "no file found" from "all files are ignored" passes `listSymlinks: true`. Then a link named as a path is returned as its own path, without reading the target, so an argument that names only a link is not "no file found".

### The globs are matched by `glob-pattern.ts`, in the way of minimatch

`path.matchesGlob()` of Node.js matches with the minimatch that Node.js bundles (10.2.6 in Node.js 22, 24 and 26), with the options `windowsPathsNoEscape`, `nonegate`, `nocomment`, and `optimizationLevel: 2`. So the reference of the syntax is, in practice, minimatch with these options.

`path.matchesGlob()` itself is not used:

- It has no option for names that start with `.`. (A walker that used it had to replace the `.` at the start of each segment of the pattern and of the path with another character.)
- It compiles the pattern again for each call in Node.js 22, and it took 150 to 320 ms for the 22,390 paths of the vscode repository, where the walk takes about 50 ms. Node.js 24 keeps the compiled pattern and took 33 to 41 ms.
- minimatch converts a segment into a regular expression, which can take exponential time (see [Time of a match of a glob](#time-of-a-match-of-a-glob)).

`glob-pattern.ts` has no dependency, and it does not import Node.js or the other modules of the walker, so it can be used in other places later.
The ignore rules are matched by `gitignore.ts` and `gitignore-pattern.ts`, which keep the meaning of Git and have no braces. The two are not merged: an option for braces in `gitignore-pattern.ts` would put the syntax of the command line into the matcher of Git, and a change for one syntax could change the other.

`compileGlobPattern(pattern, { dot })` reads a pattern in the same steps as minimatch, so that the results are the same also for patterns that are unusual:

1. `\` is replaced with `/`.
2. Braces are expanded into patterns, with the rules of the `brace-expansion` package that minimatch uses (for example, `${a,b}` and `{a}` are not expanded). The same patterns are used once.
3. Each pattern is split at `/` and made simpler as minimatch does: empty segments and `.` in the middle are removed, `name/..` is removed, and `**` after `**` is removed. A pattern that still has an empty segment, `.`, or `..` is dropped, because the paths that the walker tests never have them.
4. Each segment is parsed into the same tree as the `AST` of minimatch: text, and groups (`@(`, `?(`, `*(`, `+(`, `!(`) with alternatives. A group that is the only content of an alternative is merged into the group around it, and what follows a `!(...)` in the segment is copied into its alternatives, as minimatch does. Where a `.` at the start of a segment is not matched depends on the places of the parts in this tree, so the tree is built in the same way.
5. The tree is converted into an expression, where minimatch makes the source of a regular expression: characters, one character other than `/`, a class, a sequence, alternatives, a repetition, "the next character is not `.`", "the segment ends here", and "this does not match from here" for `!(...)`.

The expressions of the segments are compiled into one nondeterministic automaton (a Thompson NFA) for the whole path:

- A segment is followed by `/` and the next segment. `**` in the middle is "any number of segments, each followed by `/`", and `**` at the end is "one segment or more". A segment that `**` passes can not start with `.` when `dot` is false.
- The patterns that the braces expand to are alternatives at the start of the automaton.
- "The next character is not `.`" and "the segment ends here" are states that look at the next character without reading it.

The automaton is run in one of two ways:

- **With the table:** as a deterministic automaton that is built while paths are tested (a lazy DFA). A state of it is a set of the states of the NFA, and characters that all states treat in the same way share a column of the table. A test reads each character of a path once and looks up one cell of the table. A `!(...)` is a condition on the rest of the segment: its content must not match from here. The states that passed a `!(...)` carry the states of its content in the state of the table. They are advanced with the same characters, and they are dropped when the content matches. At `/` the conditions end.
- **Without the table:** all the states that can be active are advanced together for each character. When a `!(...)` is reached, its content is tested for all positions of the current segment in one pass that goes from the end of the segment to its start: a state "reaches the end" at a position if it can read the character there and its next state reaches the end at the next position. The result is kept for the segment, so each `!(...)` costs one pass for each segment. This way is used for a `!(...)` inside a `!(...)`, which the table can not carry as a condition, and when the table would have more than 2000 states or would take too much work to build, so the time and the memory stay small for any pattern. A repeated group of `!(...)`, such as `+(!(a)|!(b)|!(c))`, can be passed with any subset of its conditions, so the number of states of the table would grow exponentially.

### The globs are compared with Node.js and minimatch in the tests

`test/glob-pattern.test.ts` generates random patterns and random paths with a fixed seed, and checks that the results are the same as the reference:

- With `dot` false, the reference is `path.matchesGlob()` of the Node.js that runs the tests. This also finds a change of Node.js.
- With `dot` true, the reference is minimatch 10.2.6 with the options of Node.js, because Node.js has no `dot` option. minimatch is a devDependency for this purpose only, and its version is fixed to the one that Node.js bundles.

The patterns are made of the syntax, of groups, and of syntax that is not closed or not valid. Patterns for which the reference throws, and patterns over a limit, are not compared.
`test/walk-pattern-groups.test.ts` checks the patterns for which the split into a directory and the rest could change the meaning: `!(...)` after a directory, exclusions, and braces before the first glob character.

### The ignore file given by `--secretlintignore`

The walker looks for ignore files by name in each directory (`ignoreFileNames`), so a path such as `config/ignore` or `/shared/ignore` can not be given to it as a name.
`searchFiles()` always passes `.secretlintignore` in `ignoreFileNames`, and the walker reads it in each directory.
With `ignoreFilePath`, `searchFiles()` also resolves it from `cwd`, reads the file itself, and passes its lines as a set of `ignoreRules`. The walker puts them in a level at the working directory, so they are matched from it, and they are a source of their own (see [Levels and sources](#levels-and-sources)).
A missing file (`ENOENT`) gives a warning by `console.warn` and no rules. Any other error of reading the file is thrown.
The CLI option has no default value, so the CLI and the API take the same path.
The walker reads directories from the top, and tests each entry before it goes into a directory. It does not read an ignored directory, which also gives the Git behavior that a file in an ignored directory can not be included again.

### The matcher has no dependency and follows Git

The rules are matched by code in `@secretlint/walker` (`gitignore.ts` and `gitignore-pattern.ts`), not by a library.
The two modules do not import Node.js or the walker, so they can be used in other places later.

The manual of Git leaves details to fnmatch(3), and libraries read them differently. The matcher takes what Git does as the answer:

- A line is read as Git reads it: a byte order mark at the start of the file and a CR before the end of a line are removed, `#` starts a comment, trailing spaces are removed unless they are escaped, `!` negates, and a trailing `/` makes the rule match only directories.
- A rule without `/` (other than a trailing one) is compared with the name of an entry, and `**` in it is the same as `*`.
- A rule with `/` is compared with the path from the directory of the ignore file. `*`, `?`, and a character class do not match `/`. `**` between slashes matches any number of directories, including none.
- The comparison is by the bytes of UTF-8, as in Git: `?` matches one byte, and only A to Z are folded when case is ignored.
- A rule that Git can not parse (an unclosed character class, a backslash at the end, an unknown class name such as `[[:foo:]]`) matches nothing.

The matcher is written from the manual and from the observed results of Git. It is not a port of the source code of Git, which has a different license (GPLv2).

### Tests compare with Git

- `test/git-compat/generate-fixtures.mjs` runs `git check-ignore --no-index -v -n` for many rule sets and paths in temporary repositories, and saves the results to `test/git-compat/git-check-ignore.json`. `test/gitignore.test.ts` checks that the matcher gives the same result for every pair, with and without `ignoreCase`. The test does not need Git, and the file is created again when the matcher gets new syntax or Git changes.
- `test/walk-git-compat.test.ts` creates random trees with `.gitignore` files in several directories and checks that `walkSync()` returns the files of `git ls-files --others --exclude-standard`. It is skipped where Git is not installed.

### Tests for inputs that nobody wrote by hand

The patterns, the ignore files and the names of the files can come from someone else, such as the writer of a pull request. Two kinds of tests look for an input that takes long, throws, or gives a wrong result:

- **Known vulnerabilities:** `test/known-vulnerabilities.test.ts` runs the inputs of the published advisories of other glob libraries (minimatch, glob, brace-expansion, picomatch, micromatch, braces, glob-parent, and the same kinds of bugs in wcmatch, Go and Ruby). Each case has the id of its advisory, so the list can be compared with the advisories when new ones are published. A case that was a denial of service passes when the result comes within a time limit.
- **Properties:** `test/properties.test.ts` checks, with inputs that fast-check generates, what must be true for every input. Examples: any text is a pattern or a `GlobPatternError`; a pattern with braces matches what one of its expanded patterns matches; reading a path in parts gives the result of testing the whole path; testing an entry of a directory gives the result of testing its path; a walk of a generated tree selects the files that the matchers select. When a property fails, fast-check prints the smallest input that it found.

### Speed

Most rules are a name (`node_modules`), an extension (`*.log`), or a path without wildcards.
A matcher puts names and extensions in tables, so an entry is tested with a few table lookups, and only the other rules of the directory are tested one by one.
A rule is compiled to a list of parts for the whole name or path only when it has `?`, a character class, an escape, or `**` that is not a whole segment.
With `ignoreCase`, the name of an entry is converted to lowercase once, and all levels compare the same string.

### Each name is read once

The walker reads a directory, then the directories below it. The path of a directory is its parent's path and one more name. So the results for a directory are computed from the results for its parent and that one name, and the path from the top is not read again. Without this, the work for each directory and each file grows with the depth of the path.

Example: `.gitignore` at the top has `src/vs/base/browser/ui/codicons/codicon/codicon.ttf`, and the pattern is `**/*.ts`. The walker is in `src/vs/editor/` and enters `common/`.

| What | Computed from |
| ---- | ------------- |
| Which rules of each ignore file can match in `common/` | The rules that could match in `src/vs/editor/`, checked with `common` only. The `codicon.ttf` rule dropped out already in `src/vs/editor/`, because `editor` is not `base`. |
| The ignore state of `common/` (the levels and their rules) | The state of `src/vs/editor/`, and the ignore files of `common/` if it has any |
| Whether `model.ts` in `common/` matches `**/*.ts` | The state of the pattern after `src/vs/editor/common/`, then the characters of `model.ts` only |

For the rules: a rule with `/` keeps how many of its segments before the first `**` the directories have matched. When a name does not match the next segment, the rule is dropped for that directory and the directories below it. A rule for one directory is tried only on the way to that directory. A rule that is for a directory and every directory below it, such as `a/**` or `**/b/c`, moves to a list that the directories below share, so it is not checked again, and the rules of a directory are merged again only when the list or the rules for that directory change. A path such as a file given in the arguments reads the names of its directories without making their rules, and makes the rules only for its own directory.

For the glob: the deterministic automaton of the pattern (see [Time of a match of a glob](#time-of-a-match-of-a-glob)) has a state after each character. Each directory keeps the state after its path and `/`, and a file starts from that state. When no state is active after a directory, such as `packages/a/test/` for `packages/*/src/**/*.ts`, no file below it can match, so the walker does not read it.

There is one way to compute each result: from the parent and one name. A result for a path, such as the rules for the directory where a walk starts (`forDirectory`), reads the names of the path one by one in the same way.
A level that starts below the directory where a walk starts, such as the levels at `cwd` when a glob like `../*/**` starts above it, is kept aside and added in its directory.
A directory outside `cwd` adds no level: the walker does not read its ignore files.
The include patterns, the exclusions (`!`) and a directory given as a path are one matcher (`file-matcher.ts`): its state is the states of the patterns, and every walk uses it. A pattern that the table can not run, which has a `!(...)` inside a `!(...)` or needs too many states, has no state, and each file is tested with its whole path inside the matcher.

### Time of a match of a glob

The time of a test is at most in proportion to (the number of states of the pattern) × (the length of the path), for any pattern and any path:

- With the table, the deterministic automaton reads each character once.
- Without the table, each character advances the active states once, and each `!(...)` adds one pass over each segment. A first version tested the content of a `!(...)` from each position separately, which took a time in proportion to the square of the length of a segment: 4 seconds for a name of 4000 characters. The pass from the end of the segment takes about a millisecond for the same name.

The number of states is limited (see the Requirements: Limits), because some patterns need many: each `!(...)` has a copy of what follows it, so the size doubles with each `!(...)` in a row, and braces multiply the patterns. A pattern over a limit throws `GlobPatternError` before anything large is built. The error has a `code` for each limit, so a program does not test the text of the message. The limits in `glob-pattern.ts`:

| Limit | `code` | Value | Why |
| ----- | ------ | ----- | --- |
| Length of a pattern | `PATTERN_TOO_LONG` | 4096 | Longer than a path can be on most systems |
| Patterns from braces | `TOO_MANY_BRACE_EXPANSIONS` | 1024 | minimatch stops at 100,000 without an error |
| Depth of braces | `BRACES_TOO_DEEP` | 32 | The expansion calls itself for each depth |
| Depth of `(...)` | `GROUPS_TOO_DEEP` | 16 | The parser calls itself for each depth. Groups deeper than 3 that are not merged are text, as in minimatch |
| `!(...)` in a segment, with copies | `TOO_MANY_NEGATIONS` | 32 | The copies double with each `!(...)` in a row |
| States | `PATTERN_TOO_COMPLEX` | 50,000, and 5000 with `!(...)` | Without the table, the time of a test grows with the number of states |
| The characters U+0000 and U+0001 | `CONTROL_CHARACTER` | Not allowed | The parser uses them as marks |

Parts of the parser that scan forward are written so that they do not scan the same text many times: a `[` that is not closed is remembered, so 4000 of them do not each scan the rest of the pattern.

Measured on a pattern of random syntax and paths of 3000 characters (4000 patterns): the slowest test took 56 ms.
A regular expression takes exponential time for some patterns: `*a*a*a*a*a*b` took 5 seconds for a name of 100 characters of `a` with picomatch 4.0.7, and the walker returns in about a millisecond, including the compile.

On the 22,390 paths of the vscode repository (Node.js 22.23.5, median):

| Pattern | minimatch 10.2.6 | `glob-pattern.ts` |
| ------- | ---------------- | ----------------- |
| `**/*.{js,ts}` | 10.7 ms | 8.7 ms |
| `src/**/*.{ts,tsx,js}` | 10.5 ms | 6.5 ms |
| `**/{src,test}/**/*.ts` | 10.5 ms | 9.2 ms |
| `**/*.{json,md,yml,yaml,txt}` | 15.6 ms | 9.2 ms |
| `**/*.@(js\|ts)` | 10.5 ms | 9.2 ms |
| `**/!(*.min).js` | 9.1 ms | 9.0 ms |

Without the table, `**/!(*.min).js` took 155 ms, so `!(...)` is carried in the table. The walk of the same repository takes about 50 ms.

### Time of a match of an ignore rule

An ignore file can come from a repository that the user does not trust, so a rule must not make the walk hang.
The matcher does not use regular expressions and does not try every way to match the wildcards. When the rest of a rule does not match, only the last `*` and the last `**` move forward, which is enough to find a match if there is one.
The time of one test is at most about (length of the path)² × (length of the rule), and a rule such as `*a*a*a*a*b` or `**/a/**/a/**/a/b` is not slower than other rules.
The walker keeps the directories that it is reading in a list, not in recursive calls, so a tree as deep as the OS allows does not overflow the call stack.

### Levels and sources

Each ignore file adds a level with the rules of that file, and each level has a source: each set of `ignoreRules` (the rules of the given file), or the files of one name in `ignoreFileNames`.
The levels of one source decide by themselves, like the ignore files of Git: they are tested from the deepest level to the top, and the first level that has a matching rule decides for the source.
An entry is ignored when one source ignores it. When a source includes it again with `!`, the other levels of that source are skipped, and the other sources are still tested.
The levels are sorted by source once for each directory, so the test of an entry does not create arrays or functions.
The sets of `ignoreRules` are levels at the working directory.
A path that the user gives directly is tested with its parent directories from the working directory, because the walker did not test them on the way.

## Architecture and sequence diagrams

```mermaid
sequenceDiagram
    participant CLI as secretlint (CLI)
    participant Walker as @secretlint/walker walk()
    participant Matcher as gitignore.ts
    CLI->>CLI: read the file of --secretlintignore, if given
    CLI->>Walker: patterns, ignore file names, the given file (ignoreRules), skip names, ignoreCase
    loop each directory
        Walker->>Walker: readdir
        Walker->>Matcher: compileGitignore(ignore files of the directory)
        loop each entry
            Walker->>Matcher: testEntry(name, isDirectory), deepest level first in each source
            Matcher-->>Walker: ignored / included again / no rule
        end
    end
    Walker-->>CLI: files to lint
```

## Data model and ER diagrams

- **Level:** the directory of an ignore file, the matcher of its rules, its source, and the parent level.
- **Rule:** negated or not, directories only or not, and how it is compared: a name, an extension, path segments, or a list of parts for the whole path.

## APIs and interfaces

- `walk({ cwd, patterns, ignoreFileNames, ignoreRules, ignoreCase, ... })` and `walkSync()` of `@secretlint/walker` return all files. `walkIterateSync()` has the same options and is a generator: it gives the same files in the same order, each one when it is found. `ignoreFileNames` has the names of the ignore files that the walker looks up in each directory, and `ignoreRules` has sets of rules that are matched from `cwd`. The vocabulary has two words: an ignore file, and a rule, which is a line of one. `ignoreCase` is false by default in the library, like Git on a case-sensitive file system. The command always passes true.
- `dot` of `walk()` is false by default in the library, like `path.matchesGlob()` of Node.js. The command always passes true.
- `compileGlobPattern(pattern, { dot })` returns a function that tests a relative path with `/`, and throws `GlobPatternError` for a pattern over a limit. `compileGlobStepper(pattern, { dot })` returns the same pattern as a stepper with `start`, `advance(state, text)`, `isMatch(state)` and `test(path)`, so a path can be read in parts. For a pattern that can not be read in parts, `advance` returns `STEP_UNSUPPORTED`. They are internal to `@secretlint/walker`, and `GlobPatternError` is exported. The error has `code` (see [Time of a match of a glob](#time-of-a-match-of-a-glob)) and `pattern`.
- `compileGitignore(contents, { ignoreCase })` returns a matcher with `test(path)` for a path, and `forDirectory(dir)`, `forSubdirectory(rules, name)` and `testEntry(rules, name, isDirectory)` for the entries of a directory. It is internal to `@secretlint/walker`.

## External service integration

None.

## Data handling

Ignore files are read from the disk and kept in memory during the walk.

## Authentication and authorization notes

None.

## Security considerations

None in addition to the Requirements.

## Deployment notes

`@secretlint/walker` no longer depends on the `ignore` package (node-ignore) or on `picomatch`. It has no dependency.

The syntax of the globs changes from the one of picomatch to the one of Node.js, so the change is released in a major version. What changes for a user of the command:

- `src/**` no longer matches `src` itself, and `**` that is not a whole segment is `*`.
- `[param]` in a glob is only a class. It no longer matches the directory `[param]`. A path with such a name is given with `--no-glob`.
- `\` is a path separator and no longer an escape character.
- `{a}` and `${a,b}` are the characters themselves.
- A glob over a limit is an error.

## Alternatives considered

### Read an argument that is an existing path as a path, before it is read as a glob

A path such as `app/[param]/page.tsx` could be given without `--no-glob`, and the walker did this at first. It was not chosen, because the files then decide how an argument is read: a file `*` in a directory `**` made `secretlint "**/*"` lint that file only. Reading such an argument as both a path and a glob keeps all files of the glob, but it has two meanings for one argument, and a file can still add itself to what is linted.

### Keep picomatch for the globs

picomatch has no dependency, so the gain in the number of packages is small. It was replaced so that the walker has no dependency, and so that a glob can not take exponential time for a file name in a repository.
Its syntax has no description other than its code: some results depend on how it builds a regular expression, such as `[!a]` that matches `!` or `a`, and `@(a|b)?` that matches `a`.

### Use `path.matchesGlob()` or `fs.glob()` of Node.js

It would need no code for the syntax. It was tried (pull request 1855) and not used: Node.js has no option for names that start with `.`, it is slow in Node.js 22, and the regular expressions of minimatch can take exponential time. See [The globs are matched by `glob-pattern.ts`, in the way of minimatch](#the-globs-are-matched-by-glob-patternts-in-the-way-of-minimatch).
The development version of Node.js moves the matching into native code with a flag for `.` that the API does not give yet. If Node.js gives the option, and its time is bounded, `glob-pattern.ts` can be replaced by it, because the syntax is the same.

### Depend on minimatch

It gives the results of Node.js with the `dot` option. It converts a segment into a regular expression, and it would be a dependency again (two packages, with `brace-expansion`).

### A syntax of Secretlint's own, with only what the tools have in common

Only `*`, `?`, `**`, `[...]`, and `{a,b}`, which POSIX, EditorConfig, the Language Server Protocol, and Bash agree on, and everything else as characters. It is small, but it is one more syntax, and it has no reference that a user can try. The maintainer chose the syntax of Node.js (2026-12-20).

### Follow Bash

Bash has a manual, and it can be run as the reference in the tests, as Git is for the ignore rules. It is not installed on Windows by default, its results depend on options (`extglob`, `globstar`, `dotglob`), and `\` is its escape character, which is the path separator of Windows.

### Add braces to `gitignore-pattern.ts`

`gitignore-pattern.ts` matches the rules of `.gitignore`, which have no braces. Adding braces to it, or an option for them, would mix the syntax of the command line into the matcher of Git. The syntaxes are kept in separate modules (see the Requirements: globs have braces, ignore rules do not).

### Compile braces as alternatives in the automaton

It does not multiply the patterns: `{a,b}{a,b}{a,b}...` stays small. Node.js expands braces first, before anything else is read, so `[{a,b}]` is `[a]` and `[b]`, and `{*,**}/a` has a `**` that is a whole segment. Alternatives in the automaton can not give these results, so braces are expanded, with a limit on the number of patterns.

### Translate a glob into a regular expression

It is what minimatch and picomatch do, and the regular expressions of V8 are fast. A backtracking engine takes exponential time for some patterns and long names, and a repository can have names that someone whom the user does not trust chose.

### Run every pattern with `!(...)` without the table

It was the first version, and it is simpler. `**/!(*.min).js` took 155 ms for the 22,390 paths of the vscode repository, where minimatch takes 9 ms and the walk about 50 ms. With the conditions in the table it takes 9 ms.

### Three options for ignore rules: `ignoreFiles`, `extraIgnorePatterns`, `extraIgnoreSources`

They were the names before. The last two did the same thing, rules that are matched from `cwd` as a set of their own, and the three names used three words (file, pattern, source) for two things. They are now `ignoreFileNames` and `ignoreRules`. Decided by the maintainer (2026-12-20).

### Keep node-ignore for the rules that the fast path does not support

It was the earlier design: when an ignore file had one rule outside the simple forms, all its rules were matched by node-ignore.
It was slower for such files, and node-ignore differs from Git for some rules (`a**/b`, and the case of non-ASCII letters), so two matchers could give two answers.

### Run Git

`git ls-files` gives the exact answer, but Secretlint also runs where Git is not installed and outside a repository, and `.secretlintignore` is not a file of Git.

### Use a native walker

A walker written in Rust (the `ignore` crate of ripgrep) was measured at about the same time as this implementation for a repository of 21,000 files, and it adds a native binary for each platform.

### Follow the file system for the case of letters

It is what Git does. It was not chosen because of the principle "Reduce false positives" of the Product.

### Pass the path of the given file to the walker

The walker could take paths of ignore files and their base directories. It would add an API to the walker only for this case, while `ignoreRules` already means "rules at the working directory".

### Order the sources

The sources could be ordered, for example the given file > `.secretlintignore` > `.gitignore`, so that the strongest source with a matching rule decides, for `!` too. It was not chosen: a `!` in a stronger source would make Secretlint report the files that a weaker source leaves out, and the order would have to be explained. Combining the sources needs no order.

### Make the given file the weakest level, like Git

It was the first version of this change, like `core.excludesFile` of Git. A `!` in a `.gitignore` written for Git could then include again a file that the developer left out for Secretlint.

### Read only the given file

The given file could replace the cascaded `.secretlintignore`, like `--ignore-path` of Prettier and oxlint. It was not chosen: the given file is used mostly as a shared file, and replacing would make the `.secretlintignore` of the project stop working when a shared file is given, so files that the project leaves out would be reported (the principle "Reduce false positives"). Git and ripgrep (`--ignore-file`) also add the given file.

## Open questions

None.
