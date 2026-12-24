# @secretlint/walker

File system walker with nested `.gitignore` cascade support.

## Install

    npm install @secretlint/walker

Requires Node.js >= 22.

## Usage

```ts
import { walk } from "@secretlint/walker";

const files = await walk({
    cwd: process.cwd(),
    patterns: ["**/*.{ts,js}"],
    ignoreFileNames: [".gitignore"],
    skipDirectoryNames: [".git", "node_modules"],
});
```

## API

### `walk(options): Promise<string[]>`

| Option | Type | Default | Description |
|---|---|---|---|
| `cwd` | `string` | (required) | Absolute or relative starting directory |
| `patterns` | `string[]` | `undefined` | [Glob patterns](#glob-patterns) and/or static paths. Omit to walk all of `cwd`. Throws [`GlobPatternError`](#limits) for a pattern over a limit. |
| `ignoreFileNames` | `string[]` | `[]` | Names of ignore files that the walker looks up in each directory (e.g. `[".gitignore"]`). The rules of a file are matched from its directory and apply to its directory and below: `/dist` in `src/.gitignore` is `src/dist`. The files in `cwd` and below are read; the files in a directory outside `cwd`, such as `../shared/` of the pattern `../shared/**`, are not. The files of each name decide by themselves: a path is ignored if the files of any name ignore it, and `!` includes again only what the files of the same name ignore. |
| `ignoreRules` | `string[][]` | `[]` | Sets of ignore rules that are given directly (e.g. `[["*.log", "/dist"]]`, or the lines of an ignore file that the caller read). They are matched from `cwd`, as if they were in an ignore file in `cwd`: `/dist` is `<cwd>/dist`. A rule is a line of an ignore file. Each set decides by itself, so `!` in an ignore file or in another set does not include again what a set ignores. The rules do not reach a path outside `cwd`, such as `../shared/a.log`; use `skipDirectoryNames` / `skipFileNames` for names that must be skipped everywhere. |
| `skipDirectoryNames` | `string[]` | `[]` | Names of directories that are never searched, at any depth (e.g. `[".git", "node_modules"]`). A name is checked wherever the directory is: below `cwd`, outside `cwd` (`../shared/node_modules`), and on the path of an entry of `patterns` (`node_modules/a.js` selects nothing). `cwd` and the directories above it are not checked. A name is a whole name, not a pattern. The names follow `ignoreCase`. |
| `skipFileNames` | `string[]` | `[]` | Names of files that are never selected, in any directory (e.g. `[".secretlintrc.json"]`). Like `skipDirectoryNames`, a name is checked wherever the file is, also outside `cwd` and for a path in `patterns`. A name is a whole name, not a pattern. The names follow `ignoreCase`. |
| `ignoreCase` | `boolean` | `false` | Match ignore rules without regard to the case of A-Z, like Git with `core.ignoreCase=true` (the setting of Git on a case-insensitive file system). |
| `dot` | `boolean` | `false` | Whether `*`, `?`, `[...]` and `**` in `patterns` match a name that starts with `.`. `false` is what `path.matchesGlob()` of Node.js does. See [Glob patterns](#glob-patterns). |
| `noGlob` | `boolean` | `false` | Treat all `patterns` as literal paths. |
| `followSymlinks` | `boolean` | `true` | Follow symlinks: the ones found in a directory, and the ones named in `patterns` (a path, a directory of a path, or the directory at the start of a glob pattern). With `false`, none of them is followed; the directories from `cwd` up to the root are not checked. Cascade ignore rules still see the symlink path, never the resolved target. Cycles are broken via `realpath`. |
| `listSymlinks` | `boolean` | `false` | Only when `followSymlinks` is `false`: return symlink entries by their own path, like regular files, without resolving or reading the target. A symlink named as a path in `patterns` is returned in the same way. |

Returns absolute paths with POSIX-form separators.

On Linux a file name can have bytes that are not valid UTF-8, such as `caf\xE9.txt` in Latin-1. The returned path keeps such a byte as a lone surrogate, so convert the path before you use it:

- `toFileSystemPath(path)` returns what the functions of `node:fs` accept: the same string, or a `Buffer` for such a path.
- `toDisplayPath(path)` returns text to show or to pass to another program: the same string, or a string with `\xE9` for such a byte.
- `decodeBytes(bytes)` decodes the bytes of an ignore file that you read for `ignoreRules`, so a rule can have such a name.

```ts
import fs from "node:fs";
import { toDisplayPath, toFileSystemPath } from "@secretlint/walker";

for (const file of files) {
    console.log(toDisplayPath(file), fs.readFileSync(toFileSystemPath(file)).length);
}
```

### `walkSync(options): string[]`

Synchronous version of `walk()`. It takes the same options.

`walk()` runs the same synchronous walk internally and returns the result as a promise, because reading directories with the promise-based `fs` API is much slower when walking many files. I/O errors are reported as a rejected promise.

## Glob patterns

The entries of `patterns` select the files, and the ignore rules leave files out. The two have different syntax on purpose:
`patterns` are written side by side in one list, such as the arguments of a command line, where `{a,b}` is a useful short form.
Ignore rules are written one on each line, and they mean what they mean in Git.

### Path or glob

Each entry of `patterns` is read in this order:

1. With `noGlob: true`, every entry is a path.
2. An entry that is the path of an existing file or directory is that path, even when its name has `[`, `{`, `(`, or `?`, such as `app/[param]/page.tsx`. A directory selects all files in it.
3. Any other entry is a glob pattern.

An entry that starts with `!`, and that is not an existing path, is an exclusion: the rest of it is a glob pattern from `cwd`, and the files that it matches are left out, for every other entry (`["src", "test/**", "!**/*.css"]`). When all glob patterns are exclusions, all other files are selected. Only a `!` at the start of an entry is an exclusion: in `src/!(main).ts` it is a part of the [syntax](#syntax).

The walker walks from the directory that a glob pattern names before its first glob character: `src/**/*.ts` walks only `src`. Braces are expanded before that, so `{src,test}/**/*.ts` walks only `src` and `test`.

A leading `/` means different things in `patterns` and in ignore rules:

- An entry of `patterns` is a path as on a command line: a relative one is from `cwd`, and one that starts with `/` (or `C:/`) is from the root of the file system. `/*.md` selects the `.md` files in `/`, as `fs.glob()` of Node.js does.
- An ignore rule means what it means in Git: a rule that starts with `/` is anchored to the directory of its ignore file, and a rule of `ignoreRules` to `cwd`. `/dist` in a `.gitignore` leaves out only `dist` next to that `.gitignore`.

### Syntax

The syntax of a glob pattern is the one of [`path.matchesGlob()`](https://nodejs.org/docs/latest-v24.x/api/path.html#pathmatchesglobpath-pattern) of Node.js, with the two [differences](#differences-from-nodejs) below.
Node.js matches with [minimatch](https://github.com/isaacs/minimatch) and describes the syntax in ["Glob patterns" of its `fs` documentation](https://github.com/nodejs/node/blob/main/doc/api/fs.md#glob-patterns).
This package does not depend on minimatch or on `path.matchesGlob()`: it has its own matcher (`src/glob-pattern.ts`).

A pattern is read in these steps:

1. `\` is replaced with `/`. `\` is a path separator on every platform, not an escape character, so a pattern made with `path.join()` on Windows works. A special character can not be escaped: pass a path that exists, or use `noGlob`.
2. Braces are expanded into a list of patterns, before anything else is read. A path matches if one of the patterns matches.
3. Each pattern is split into segments at `/`. Separators in a row are one separator, and `name/..` is removed.
4. Each segment of the pattern is matched with one segment of the path. `**` as a whole segment matches any number of segments.

| Syntax | Matches |
| ------ | ------- |
| `*` | Any characters in a segment, including none |
| `?` | One character in a segment |
| `**` as a whole segment | Any number of segments, including none. At the end of a pattern, one segment or more: `src/**` does not match `src` |
| `**` in a segment with other characters | The same as `*`: `src/**.js` does not match `src/x/a.js` |
| `[abc]` | One of the characters |
| `[a-z]` | One character in the range |
| `[!abc]`, `[^abc]` | One character that is not in the list |
| `[[:alpha:]]` | One character of a named class: `alnum`, `alpha`, `ascii`, `blank`, `cntrl`, `digit`, `graph`, `lower`, `print`, `punct`, `space`, `upper`, `word`, `xdigit`. A named class can be used with other members: `[[:digit:]a-f]` |
| `{a,b}` | Each member. Braces can be in braces, and a member can have `/` and any other syntax |
| `{1..5}`, `{a..e}` | Each member of the sequence. `{1..9..3}` has a step, and `{01..10}` keeps the zeros |
| `@(a\|b)` | One of the alternatives |
| `?(a\|b)` | None or one of the alternatives |
| `*(a\|b)` | Any number of the alternatives, including none |
| `+(a\|b)` | One or more of the alternatives |
| `!(a\|b)` | Anything in the segment but the alternatives. What follows it in the segment is a part of what must not match: `!(a)b` does not match `ab`, and it matches `aab` |

What is not this syntax is the characters themselves:

- `(`, `)` and `|` without one of `@?*+!` before `(`: `app/(group)/*` matches the directory `(group)`
- Braces without `,` or a sequence: `a{b}c`. Braces after `$`: `${a,b}`
- Syntax that is not closed: `[a`, `{a,b`, `@(a|b`
- `[a]`, a class of one character, is the character `a`
- `!` and `#` at the start of a pattern. The walker reads `!` at the start of an entry of `patterns` before the pattern is compiled (see [Path or glob](#path-or-glob)), so write `@(!(a))` for a pattern that starts with `!(a)`

A pattern that starts with `./`, `../` or `/`, or that ends with `/`, matches no path, because the paths that are tested are relative to the directory that is walked. The walker takes the part of a pattern before the first segment with glob characters as that directory, so `./src/**/*.ts` and `../lib/*.js` work in `patterns`.

### Names that start with `.`

With `dot: false`, which is the default and what Node.js does:

- `*`, `?`, `[...]` and a group such as `@(...)` at the start of a segment do not match a `.` there: `*` does not match `.env`
- `**` does not match a segment that starts with `.`: `**/*.yml` does not match `.github/a.yml`
- A pattern that has the `.` itself matches: `.*`, `**/.env`, `.github/**`, `{.,}*`

With `dot: true`, a `.` at the start of a segment is matched like any other character: `**/*` matches every file.

A path that is passed as a path, and a walk without `patterns`, select dotfiles with any value of `dot`.

### Differences from Node.js

- **The `dot` option.** `path.matchesGlob()` and `fs.glob()` have no option to match names that start with `.`. The walker has `dot`, and with `dot: false` the results are the same as Node.js.
- **The case of letters.** Node.js ignores the case of letters on Windows and macOS. The walker does not ignore it on any platform, so the same pattern selects the same files everywhere.
- **Patterns that Node.js throws for.** Node.js throws a `SyntaxError` for a few patterns, such as a named class next to `-` (`[[:alpha:]-]`). The walker reads them by the rules above.
- **Limits.** A pattern over a [limit](#limits) is an error. minimatch stops the expansion of braces at 100,000 patterns without an error.
- **Characters outside of the Basic Multilingual Plane.** `?` and a class match one UTF-16 code unit, so a character such as an emoji is two.

### Time of matching

The matcher does not convert a pattern into a regular expression. A regular expression of JavaScript tries the ways to match one after another, and with a pattern such as `*a*a*a*a*a*b` the number of ways grows exponentially with the length of the path (ReDoS). minimatch and picomatch convert a pattern into a regular expression.

The matcher compiles a pattern into states and advances all the states that can be active together, one character of the path at a time ([Regular Expression Matching Can Be Simple And Fast](https://swtch.com/~rsc/regexp/regexp1.html), [Glob Matching Can Be Simple And Fast Too](https://research.swtch.com/glob)). So:

- The time of a test is at most in proportion to (the number of states of the pattern) x (the length of the path). It never goes back in the path.
- For a pattern without `!(...)`, the sets of active states are kept in a table while paths are tested, so a test is one lookup in the table for each character of the path.
- `!(...)` means that its content does not match from a position to the end of the segment. The states that passed a `!(...)` carry the states of its content in the table, and they are dropped when the content matches, so a pattern with `!(...)` uses the table too.
- A `!(...)` inside a `!(...)`, a repeated group of many `!(...)` such as `+(!(a)|!(b)|!(c))`, and a pattern whose table would have more than 2000 entries, are run without the table: all active states are advanced for each character, and the content of a `!(...)` is tested for all positions of a segment in one pass from the end of the segment. It is slower, and it stays in proportion to the length.

### Limits

`walk()` and `walkSync()` throw a `GlobPatternError` for a pattern over one of these limits. The limits keep the time and the memory of compiling a pattern small.

The error has `code`, which says which limit, and `pattern`, the entry of `patterns` as it was given. The codes are stable: test `error.code`, not the text of `error.message`.

| `code` | Limit | Value |
| ------ | ----- | ----- |
| `PATTERN_TOO_LONG` | Length of a pattern | 4096 characters |
| `TOO_MANY_BRACE_EXPANSIONS` | Patterns that the braces of a pattern expand to | 1024, and 262,144 characters in total |
| `BRACES_TOO_DEEP` | Depth of braces in braces | 32 |
| `GROUPS_TOO_DEEP` | Depth of `(...)` in `(...)` | 16. As in minimatch, a group deeper than 3 is the characters themselves, unless it can be merged into the group around it (`@(a\|@(b))`) |
| `TOO_MANY_NEGATIONS` | `!(...)` in a segment | 32, counted with the copies that are made: each `!(...)` gets a copy of what follows it in the segment, so the count doubles with each `!(...)` in a row |
| `PATTERN_TOO_COMPLEX` | States that a pattern is compiled into | 50,000, and 5000 for a pattern with `!(...)` |
| `CONTROL_CHARACTER` | The pattern has the control character U+0000 or U+0001 | |

```ts
import { walk, GlobPatternError } from "@secretlint/walker";

try {
    await walk({ cwd, patterns: ["{1..100000}.txt"] });
} catch (error) {
    if (error instanceof GlobPatternError && error.code === "TOO_MANY_BRACE_EXPANSIONS") {
        // ...
    }
}
```

### Tests against minimatch

Node.js 22, 24 and 26 bundle minimatch 10.2.6 and call it with fixed options. This version is in `devDependencies`, only for the tests.
`test/glob-pattern.test.ts` compares the matcher for random patterns and paths. With `dot: false` the reference is `path.matchesGlob()` of the Node.js that runs the tests. Node.js has no `dot` option, so with `dot: true` the reference is minimatch.

### Ignore rules

Ignore rules (`ignoreRules` and the contents of the files of `ignoreFileNames`) have the meaning of a `.gitignore` of Git ([PATTERN FORMAT](https://git-scm.com/docs/gitignore#_pattern_format)): comments, `!` negation, a trailing `/` for directories, `*`, `?`, `[...]` with ranges and POSIX classes, `\` escapes, and `**`. They are matched by this package without a dependency (`src/gitignore.ts`), and the tests compare the results with `git check-ignore` and `git ls-files`. Brace expansion is **not** supported here, as in Git; spell out alternatives explicitly. Trailing `/**` matches contents only — write `**/node_modules` (no `/**`) when you want to prune the directory entry itself.

## Semantics

- Cascade ignore: each directory's ignore-file rules are layered on top of the parent's. The rules of a deeper ignore file are stronger, and the last matching rule of a file decides, as in Git.
- A path in an ignored directory is ignored, and a rule can not include it again, as in Git.
- A rule that Git can not parse, such as an unclosed `[`, matches nothing.
- When a directory matches an ignore rule, the walker does not call `readdir` on it (subtree pruning).
- Directory symlinks are followed by default (`followSymlinks: true`). The symlink's path — not the resolved target — drives ignore matching, and `realpath` is used to detect cycles.
- With `followSymlinks: false`, a symlink is never followed, wherever it comes from. `**/*` skips the link `src`, and so do the patterns `src`, `src/a.txt`, `src/**`, and `{src,lib}/**` (only `lib` is walked). A path outside `cwd` is checked only itself, and `cwd` and the directories above it are not checked.
- `ENOENT` / `EACCES` during `readdir` / `stat` / ignore-file reads are tolerated; other I/O errors are thrown.

## Tests against Git

`test/git-compat/git-check-ignore.json` has the results of `git check-ignore` for many rules and paths, and `test/gitignore.test.ts` compares the matcher with them. Create the file again with `node test/git-compat/generate-fixtures.mjs` (it needs Git) after adding rules to the script.
`test/walk-git-compat.test.ts` compares `walkSync()` with `git ls-files` for random trees, and it is skipped where Git is not installed.

## License

MIT © azu
