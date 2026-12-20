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
    ignoreFiles: [".gitignore"],
    extraIgnorePatterns: ["**/.git", "**/node_modules"],
});
```

## API

### `walk(options): Promise<string[]>`

| Option | Type | Default | Description |
|---|---|---|---|
| `cwd` | `string` | (required) | Absolute or relative starting directory |
| `patterns` | `string[]` | `undefined` | [Glob patterns](#glob-patterns) and/or static paths. Omit to walk all of `cwd`. Throws `IncludeGlobError` for a pattern over a [limit](#limits). |
| `ignoreFiles` | `string[]` | `[]` | Names of ignore files honoured per directory in cascade order (e.g. `[".gitignore"]`). The files of each name are a source of their own: a path is ignored if any source ignores it, and `!` includes again only what the same source ignores. |
| `extraIgnorePatterns` | `string[]` | `[]` | Hard-coded ignore patterns added at the cascade root. They are a source of their own, so `!` in an ignore file does not include again what they ignore. |
| `extraIgnoreSources` | `string[][]` | `[]` | More sets of ignore patterns anchored at `cwd`, each a source of its own (e.g. the rules of an ignore file given by the user). |
| `ignoreCase` | `boolean` | `false` | Match ignore rules without regard to the case of A-Z, like Git with `core.ignoreCase=true` (the setting of Git on a case-insensitive file system). |
| `dot` | `boolean` | `false` | Whether `*`, `?`, `[...]` and `**` in `patterns` match a name that starts with `.`. `false` is what `path.matchesGlob()` of Node.js does. See [Glob patterns](#glob-patterns). |
| `noGlob` | `boolean` | `false` | Treat all `patterns` as literal paths. |
| `followSymlinks` | `boolean` | `true` | Descend into directory symlinks during search. Cascade ignore rules still see the symlink path, never the resolved target. Cycles are broken via `realpath`. |
| `listSymlinks` | `boolean` | `false` | Only when `followSymlinks` is `false`: return symlink entries by their own path, like regular files, without resolving or reading the target. |

Returns absolute paths with POSIX-form separators.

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

A glob pattern that starts with `!` leaves out the files that the rest of it matches. When all glob patterns start with `!`, all other files are selected.

### Syntax

The syntax of a glob pattern is the one of [`path.matchesGlob()`](https://nodejs.org/docs/latest-v24.x/api/path.html#pathmatchesglobpath-pattern) of Node.js, with the two [differences](#differences-from-nodejs) below.
Node.js matches with [minimatch](https://github.com/isaacs/minimatch) and describes the syntax in ["Glob patterns" of its `fs` documentation](https://github.com/nodejs/node/blob/main/doc/api/fs.md#glob-patterns).
This package does not depend on minimatch or on `path.matchesGlob()`: it has its own matcher (`src/include-glob.ts`).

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
- `!(...)` must know if its content matches from a position to the end of the segment. This is computed for all positions of a segment in one pass from the end of the segment, so it stays in proportion to the length. A pattern with `!(...)` does not use the table, and it is slower than other patterns.

### Limits

`walk()` and `walkSync()` throw an `IncludeGlobError` for a pattern over one of these limits, with the pattern and the reason in the message. The limits keep the time and the memory of compiling a pattern small.

| Limit | Value |
| ----- | ----- |
| Length of a pattern | 4096 characters |
| Patterns that the braces of a pattern expand to | 1024 |
| Depth of braces in braces | 32 |
| Depth of `(...)` in `(...)` | 3 as in minimatch: a deeper group is the characters themselves, unless it can be merged into the group around it (`@(a\|@(b))`). Depth 16 with merged groups |
| `!(...)` in a segment | 32, counted with the copies that are made: each `!(...)` gets a copy of what follows it in the segment, so 4 in a row are 15 |
| States of a pattern | 50,000, and 5000 for a pattern with `!(...)` |

A pattern can not have the control characters U+0000 and U+0001.

### Tests against minimatch

Node.js 22, 24 and 26 bundle minimatch 10.2.6 and call it with fixed options. This version is in `devDependencies`, only for the tests.
`test/include-glob.test.ts` compares the matcher with it for random patterns and paths, with `dot` false and true, and with `path.matchesGlob()` of the Node.js that runs the tests.

### Ignore rules

Ignore patterns (`extraIgnorePatterns`, `extraIgnoreSources` and the contents of `ignoreFiles`) have the meaning of a `.gitignore` of Git ([PATTERN FORMAT](https://git-scm.com/docs/gitignore#_pattern_format)): comments, `!` negation, a trailing `/` for directories, `*`, `?`, `[...]` with ranges and POSIX classes, `\` escapes, and `**`. They are matched by this package without a dependency (`src/gitignore.ts`), and the tests compare the results with `git check-ignore` and `git ls-files`. Brace expansion is **not** supported here, as in Git; spell out alternatives explicitly. Trailing `/**` matches contents only — write `**/node_modules` (no `/**`) when you want to prune the directory entry itself.

## Semantics

- Cascade ignore: each directory's ignore-file rules are layered on top of the parent's. The rules of a deeper ignore file are stronger, and the last matching rule of a file decides, as in Git.
- A path in an ignored directory is ignored, and a rule can not include it again, as in Git.
- A rule that Git can not parse, such as an unclosed `[`, matches nothing.
- When a directory matches an ignore rule, the walker does not call `readdir` on it (subtree pruning).
- Directory symlinks are followed by default (`followSymlinks: true`). The symlink's path — not the resolved target — drives ignore matching, and `realpath` is used to detect cycles.
- `ENOENT` / `EACCES` during `readdir` / `stat` / ignore-file reads are tolerated; other I/O errors are thrown.

## Tests against Git

`test/git-compat/git-check-ignore.json` has the results of `git check-ignore` for many rules and paths, and `test/gitignore.test.ts` compares the matcher with them. Create the file again with `node test/git-compat/generate-fixtures.mjs` (it needs Git) after adding rules to the script.
`test/walk-git-compat.test.ts` compares `walkSync()` with `git ls-files` for random trees, and it is skipped where Git is not installed.

## License

MIT © azu
