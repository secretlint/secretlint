# @secretlint/node

Secretlint client library for Node.js.

An engine handles

- Read files and Lint these and Output results
    - IO and Core and Formatter

## Install

Install with [npm](https://www.npmjs.com/):

    npm install @secretlint/node

## Usage

Create a `.secretlintrc.json` in the working directory. The [built-in rules](https://github.com/secretlint/secretlint#built-in-rules) need no install. For example:

```json
{
    "rules": [{ "id": "@secretlint/secretlint-rule-preset-recommend" }]
}
```

Save the following as `lint.mjs` and run `node lint.mjs path/to/file.txt`:

```js
import { createEngine } from "@secretlint/node";

const engine = await createEngine({
    color: false,
    maskSecrets: true,
    cwd: process.cwd(),
    formatter: "stylish",
});
const result = await engine.executeOnFiles({ filePathList: process.argv.slice(2) });
console.log(result.output);
process.exitCode = result.ok ? 0 : 1;
```

`maskSecrets: true` hides detected secret values in lint messages, and in the lines of the file that the `pretty-error` formatter shows.

`profile: true` enables the profiler of [`@secretlint/profiler`](../profiler). The profiler is disabled by default because profiling costs performance.

```js
import { createEngine } from "@secretlint/node";
import { secretLintProfiler } from "@secretlint/profiler";

const engine = await createEngine({
    cwd: process.cwd(),
    formatter: "stylish",
    profile: true,
});
await engine.executeOnFiles({ filePathList: process.argv.slice(2) });
// the totals for each type and id. See the README of `@secretlint/profiler`
const stats = secretLintProfiler.getStats();
```

`executeOnFiles` returns an object with the formatted `output` string, an `ok` flag, and the lint `results` of the files. `ok` is `false` if any file has a lint message. Configuration and file-reading errors reject the promise.

`filePathList` is any iterable of file paths, such as an array or a generator, and the results are in its order. With a generator that finds files while it is iterated, such as `walkIterateSync()` of [`@secretlint/walker`](../walker), the lint of many files starts before all files are found.

### Mask the reported values

`applyMask(content, messages)` returns the content with the reported values replaced by `*`. It does not read or write a file.
It is the function of [`@secretlint/core`](../core). It returns a string for a string, and bytes for bytes. Pass the bytes of a file, because it keeps all other bytes, also in a file that is not valid UTF-8, such as a `.zsh_history` with Japanese commands.

```js
import fs from "node:fs";
import { applyMask, createEngine } from "@secretlint/node";

const engine = await createEngine({ cwd: process.cwd(), formatter: "stylish" });
const { results } = await engine.executeOnFiles({ filePathList: process.argv.slice(2) });
for (const { filePath, messages } of results) {
    if (messages.length > 0) {
        fs.writeFileSync(filePath, applyMask(fs.readFileSync(filePath), messages));
    }
}
```

The bytes must be the same content as the linted one. If a file can be changed during the lint, compare it before writing.

## Changelog

See [Releases page](https://github.com/secretlint/secretlint/releases).

## Running tests

Install devDependencies and Run `npm test`:

    npm test

## Contributing

Pull requests and stars are always welcome.

For bugs and feature requests, [please create an issue](https://github.com/secretlint/secretlint/issues).

1. Fork it!
2. Create your feature branch: `git checkout -b my-new-feature`
3. Commit your changes: `git commit -am 'Add some feature'`
4. Push to the branch: `git push origin my-new-feature`
5. Submit a pull request :D

## Author

- [github/azu](https://github.com/azu)
- [twitter/azu_re](https://twitter.com/azu_re)

## License

MIT © azu
