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

How a glob is split into a directory to walk and the rest, symbolic links, and the lint of the chosen files.

## Implementation approach

`searchFiles()` of the `secretlint` package calls `walk()` of `@secretlint/walker` with the built-in rules, the names of the ignore files, and `ignoreCase: true`.

### The globs of the user are matched by `include-glob.ts`

The walker splits a glob into the directory to walk and the rest, and tests the path of each file from that directory with `compileIncludeGlob()` of `include-glob.ts`.
The module has no dependency, and it does not import Node.js or the other modules of the walker, so it can be used in other places later.
The ignore rules are matched by `gitignore.ts` and `glob.ts`, which keep the meaning of Git and have no braces. The two are not merged: an option for braces in `glob.ts` would put the syntax of the command line into the matcher of Git, and a change for one syntax could change the other.

`compileIncludeGlob()` parses a pattern into parts (characters, `?`, classes, `*`, `**`, and groups for braces and extglobs), and compiles them into a nondeterministic automaton (a Thompson NFA):

- Braces are groups of alternatives in the automaton, not expanded into many patterns, so `{a,b}{a,b}{a,b}...` does not make the number of patterns grow exponentially. A range such as `{1..10}` is expanded into its members, up to 10,000.
- `**` as a whole segment becomes "any characters" with the `/` next to it: `**/` matches nothing or characters that end with `/`, and `/**` at the end matches nothing or `/` and characters. The details of picomatch, such as `**` in braces and `**` before `{`, follow the results of picomatch, which the tests check.
- The automaton is run as a deterministic automaton that is built while paths are tested (a lazy DFA). A state of it is a set of the states of the NFA, and characters that all states treat in the same way share a column of the table. A test reads each character of a path once and looks up one cell of the table.
- `!(...)` can not be expressed by such an automaton. A pattern with it is run on the NFA directly: at each position, the alternatives are run on the rest of the name, and the positions that they do not reach are where the part after `!(...)` starts.
- When the deterministic automaton would have more than 2,000 states, the test runs on the NFA directly, so the memory stays small for any pattern.

A path that is the same as the pattern matches it, and `./` at the start of a pattern is removed, as in picomatch.

### The globs are compared with picomatch in the tests

`test/include-glob.test.ts` generates random patterns from the syntax and random paths with a fixed seed, and checks that the results are the same as picomatch, which is a devDependency for this purpose only.
The cases in which Secretlint follows Bash instead of picomatch (see the Requirements) are tested one by one, and the tokens that picomatch reads in its own way (`?` after an extglob, `**` next to an extglob, `***`) are left out of the random patterns.

### The ignore file given by `--secretlintignore`

The walker looks for ignore files by name in each directory (`ignoreFiles`), so a path such as `config/ignore` or `/shared/ignore` can not be given to it as a name.
`searchFiles()` always passes `.secretlintignore` in `ignoreFiles`, and the walker reads it in each directory.
With `ignoreFilePath`, `searchFiles()` also resolves it from `cwd`, reads the file itself, and passes its lines in `extraIgnoreSources`. The walker puts them in a level at the working directory, so they are matched from it, and they are a source of their own (see [Levels and sources](#levels-and-sources)).
A missing file (`ENOENT`) gives a warning by `console.warn` and no rules. Any other error of reading the file is thrown.
The CLI option has no default value, so the CLI and the API take the same path.
The walker reads directories from the top, and tests each entry before it goes into a directory. It does not read an ignored directory, which also gives the Git behavior that a file in an ignored directory can not be included again.

### The matcher has no dependency and follows Git

The rules are matched by code in `@secretlint/walker` (`gitignore.ts` and `glob.ts`), not by a library.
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

### Speed

Most rules are a name (`node_modules`), an extension (`*.log`), or a path without wildcards.
A matcher puts names and extensions in tables, so an entry is tested with a few table lookups, and only the other rules of the directory are tested one by one.
A rule is compiled to a list of parts for the whole name or path only when it has `?`, a character class, an escape, or `**` that is not a whole segment.
With `ignoreCase`, the name of an entry is converted to lowercase once, and all levels compare the same string.

### Time of a match of a glob

The time of a test is in proportion to the length of the path for a pattern without `!(...)`, because the deterministic automaton reads each character once.
With `!(...)`, it is at most (length of a name)² × (number of states).
picomatch builds a regular expression, and a backtracking engine takes exponential time for some patterns: `*a*a*a*a*a*b` took 5 seconds for a name of 100 characters of `a` with picomatch 4.0.7, and the walker returns in about a millisecond, including the compile.

The matcher is slower than the regular expressions of picomatch for a long path: on the 22,390 paths of the vscode repository (69 characters on average), a pattern such as `**/*.{js,ts}` takes about 8 ms where picomatch takes about 5 ms. The walk of the same repository takes about 60 ms, and the difference is within its variation.

### Time of a match of an ignore rule

An ignore file can come from a repository that the user does not trust, so a rule must not make the walk hang.
The matcher does not use regular expressions and does not try every way to match the wildcards. When the rest of a rule does not match, only the last `*` and the last `**` move forward, which is enough to find a match if there is one.
The time of one test is at most about (length of the path)² × (length of the rule), and a rule such as `*a*a*a*a*b` or `**/a/**/a/**/a/b` is not slower than other rules.
The walker keeps the directories that it is reading in a list, not in recursive calls, so a tree as deep as the OS allows does not overflow the call stack.

### Levels and sources

Each ignore file adds a level with the rules of that file, and each level has a source: the built-in rules (`extraIgnorePatterns`), each set of `extraIgnoreSources`, or the files of one name in `ignoreFiles`.
The levels of one source decide by themselves, like the ignore files of Git: they are tested from the deepest level to the top, and the first level that has a matching rule decides for the source.
An entry is ignored when one source ignores it. When a source includes it again with `!`, the other levels of that source are skipped, and the other sources are still tested.
The levels are sorted by source once for each directory, so the test of an entry does not create arrays.
The built-in rules and the sets of `extraIgnoreSources` are levels at the working directory.
A path that the user gives directly is tested with its parent directories from the working directory, because the walker did not test them on the way.

## Architecture and sequence diagrams

```mermaid
sequenceDiagram
    participant CLI as secretlint (CLI)
    participant Walker as @secretlint/walker walk()
    participant Matcher as gitignore.ts
    CLI->>CLI: read the file of --secretlintignore, if given
    CLI->>Walker: patterns, ignore file names, built-in rules, the given file (extraIgnoreSources), ignoreCase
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

- `walk({ cwd, patterns, ignoreFiles, extraIgnorePatterns, ignoreCase, ... })` and `walkSync()` of `@secretlint/walker`. `ignoreCase` is false by default in the library, like Git on a case-sensitive file system. The command always passes true.
- `compileIncludeGlob(pattern)` returns a function that tests a relative path with `/`. It is internal to `@secretlint/walker`.
- `compileGitignore(contents, { ignoreCase })` returns a matcher with `test(path)` for a path, and `forDirectory(dir)` and `testEntry(rules, name, isDirectory)` for the entries of a directory. It is internal to `@secretlint/walker`.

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

## Alternatives considered

### Keep picomatch for the globs

picomatch has no dependency, so the gain in the number of packages is small. It was replaced so that the walker has no dependency, and so that a glob can not take exponential time for a file name in a repository.

### Add braces to `glob.ts`

`glob.ts` matches the rules of `.gitignore`, which have no braces. Adding braces to it, or an option for them, would mix the syntax of the command line into the matcher of Git. The syntaxes are kept in separate modules (see the Requirements: globs have braces, ignore rules do not).

### Expand braces into patterns and match each with `glob.ts`

Most tools expand braces first. The number of patterns grows exponentially with the number of braces, and `glob.ts` differs from picomatch in other points: it matches bytes of UTF-8, and an unclosed `[` matches nothing.

### Translate a glob into a regular expression

It is what picomatch does, and the regular expressions of V8 are fast. A backtracking engine takes exponential time for some patterns and long names, and a repository can have names that someone whom the user does not trust chose.

### Follow every result of picomatch

Some results of picomatch depend on how it builds a regular expression, such as `[!a]` that matches `!` and `@(a|b)?` that matches `a`. Copying them would mean copying the regular expressions, and the cases are listed in the Requirements instead.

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

The walker could take paths of ignore files and their base directories. It would add an API to the walker only for this case, while `extraIgnorePatterns` already means "rules at the working directory".

### Order the sources

The sources could be ordered, for example the given file > `.secretlintignore` > `.gitignore`, so that the strongest source with a matching rule decides, for `!` too. It was not chosen: a `!` in a stronger source would make Secretlint report the files that a weaker source leaves out, and the order would have to be explained. Combining the sources needs no order.

### Make the given file the weakest level, like Git

It was the first version of this change, like `core.excludesFile` of Git. A `!` in a `.gitignore` written for Git could then include again a file that the developer left out for Secretlint.

### Read only the given file

The given file could replace the cascaded `.secretlintignore`, like `--ignore-path` of Prettier and oxlint. It was not chosen: the given file is used mostly as a shared file, and replacing would make the `.secretlintignore` of the project stop working when a shared file is given, so files that the project leaves out would be reported (the principle "Reduce false positives"). Git and ripgrep (`--ignore-file`) also add the given file.

## Open questions

None.
