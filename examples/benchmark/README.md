# @secretlint/benchmark

Internal benchmark for Secretlint

## Install

Install with [npm](https://www.npmjs.com/):

    npm install @secretlint/benchmark

## Usage

- [ ] Write usage instructions

## ns/byte

`bytes.mjs` measures how long Secretlint takes for a byte. The time of a run depends on the size of the directory, and the time for a byte does not, so it shows which part of the work is slow for any directory.

    pnpm run build
    pnpm run bench:bytes ../react --preset canary

It prints two tables:

- **Stages**: open, read, keyword scan, and line check. It runs the code of Secretlint for the files on `--threads` threads. The cost of a stage is the difference from the run without it, so a small stage can be a little below 0 by noise. A small file costs mostly µs/file, and a large file costs mostly ns/byte.
- **Command**: the elapsed time and the CPU time of `secretlint`, and the idle time: the cores that had no work. A faster stage lowers the CPU time. Work that starts earlier or runs on more threads lowers the idle time.

To compare a change, measure its checkout with `--root <dir>`, and its single-executable binary with `--binary <path>`.
The command table needs `bash`.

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
