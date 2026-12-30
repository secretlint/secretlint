# Fuzzing

The fuzz targets of this directory are run by [Jazzer.js](https://github.com/CodeIntelligenceTesting/jazzer.js),
which changes the inputs in the ways that reach new code of the package (coverage-guided fuzzing).
They look for what the tests can not list: an input that throws an unexpected error, takes seconds,
or for which two ways to get a result differ.

```
pnpm run build
pnpm run fuzz                                  # each target for 30 seconds
pnpm run fuzz --seconds 600 glob-pattern       # one target for 10 minutes
```

| Target | Input | What must be true for any input |
| --- | --- | --- |
| `glob-pattern` | A glob pattern in the first line, a path in each of the next lines | The pattern is compiled or is a `GlobPatternError`. Reading a path in parts gives the result of testing the whole path. `dot: true` matches every path that `dot: false` matches. |
| `gitignore` | A path in the first line, the content of an ignore file in the next lines | The content is compiled and the path is tested without an error. Testing an entry of a directory gives the result of testing its path. |

For both targets, an input may not take longer than 5 seconds. An input is at most 512 bytes.

- `corpus/<target>/` has the inputs to start from. They are in the repository.
- `.corpus/<target>/` gets the inputs that reached new code. They are not in the repository, so a run on another machine starts from `corpus/<target>/`.
- `artifacts/<target>/` gets an input that failed, as a file `crash-*` or `timeout-*`.

## When a run fails

1. The output shows the error and the input. Run the input again: `pnpm exec jazzer fuzz/<target>.fuzz.mjs fuzz/artifacts/<target>/crash-<hash> --sync`.
2. Fix the bug, and add the input as a case to `test/glob-pattern.test.ts`, `test/gitignore.test.ts` or `test/known-vulnerabilities.test.ts`.
3. If the input reaches code that the inputs of `corpus/<target>/` do not, add it there with a name that tells what it is.

CI (`.github/workflows/fuzz.yml`) runs the targets for 60 seconds each for a pull request that changes this package, and for 10 minutes each every week. When a run fails, the inputs that failed are the artifact `fuzz-artifacts` of the run.
