# @secretlint/binary-compiler

Single executable binary compiler for secretlint using [bun](https://bun.sh/)

## Supported Platform

[Releases page](https://github.com/secretlint/secretlint/releases) includes the following platform binaries:

| Platform | Arch  | FileName                               | 
|----------|-------|----------------------------------------|
| Linux    | x64   | `secretlint-<version>-linux-x64`       |
| Linux    | arm64 | `secretlint-<version>-linux-arm64`     |
| Windows  | x64   | `secretlint-<version>-windows-x64.exe` |
| macOS    | x64   | `secretlint-<version>-darwin-x64`      |
| macOS    | arm64 | `secretlint-<version>-darwin-arm64`    |

Checksum files are available as `secretlint-<version>-sha256sum.txt`

## Built-in Rules

This binary includes the following rules:

- The built-in rules of `@secretlint/core`: [@secretlint/secretlint-rule-preset-recommend](https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/preset-recommend.md), `@secretlint/secretlint-rule-preset-canary`, [@secretlint/secretlint-rule-pattern](https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/pattern.md), `@secretlint/secretlint-rule-azure`, and each rule of the presets by its id
- [@secretlint/secretlint-formatter-sarif](https://www.npmjs.com/package/@secretlint/secretlint-formatter-sarif)

## Custom rules and configuration files

The binary loads custom rules, presets, and formatters from `node_modules` of the current directory or of a directory above it, and reads `.secretlintrc.js`, `.secretlintrc.cjs`, and `.secretlintrc.ts`.

The binaries for Linux and Windows are compiled ahead of time ([Bun AOT](https://bun.com/docs/compiler/aot)), and they have no JIT compiler.
The code of a custom rule is interpreted, so a rule that loops over the characters of a file by itself is slower than with the npm package. Use the npm package if such a rule is too slow.
The binaries for macOS have a JIT compiler instead. They are larger and start slower than the other binaries, and they do not have this limit.

The binary does not read `.env` and `bunfig.toml` of the current directory.

## CURRENT PROBLEM

- Output binaries are not code-signed.

## Usage

```bash
#!/usr/bin/env bash
set -euo pipefail
# Get current architecture
SECRETLINT_VERSION="x.x.x"
ARCH=$(uname -m)
OS=$(uname -s | tr '[:upper:]' '[:lower:]')
# Map architecture to the expected format
case "$ARCH" in
    x86_64)
        ARCH="x64"
        ;;
    aarch64)
        ARCH="arm64"
        ;;
    arm64)
        ARCH="arm64"
        ;;
    *)
        echo "Unsupported architecture: $ARCH"
        exit 1
        ;;
esac

# Download the binary
echo "Downloading https://github.com/secretlint/secretlint/releases/download/v${SECRETLINT_VERSION}/secretlint-${SECRETLINT_VERSION}-${OS}-${ARCH}"
curl -sSL "https://github.com/secretlint/secretlint/releases/download/v${SECRETLINT_VERSION}/secretlint-${SECRETLINT_VERSION}-${OS}-${ARCH}" -o secretlint
chmod +x secretlint
# init .secretlintrc.json
./secretlint --init
# Run secretlint
./secretlint "**/*"
```

## Changelog

See [Releases page](https://github.com/secretlint/secretlint/releases).

## Development

```bash
# build secretlint using Node.js
pnpm install
pnpm run build
# build binary using bun
cd publish/binary-compiler
bun run build-binary
./dist/secretlint-<version>-<platform>-<arch> --help
```

`build-binary` builds the binary of the platform that it runs on. Bun can not compile ahead of time for another platform, so the release workflow builds the Linux and Windows binaries on their own platforms.
The macOS binaries are cross-compiled on Linux without AOT, so the release does not need a macOS runner:

```bash
bash build-binary.sh --no-aot darwin-x64 darwin-arm64
```

## Running tests

Build the binary and check it: `--init`, `--help`, `"**/*"`, the worker thread, rules in `node_modules` (including a rule packed as it is published to npm), and so on.

```sh
bun run test:binary
```

`bun run test:binary:darwin` builds the macOS binaries on Linux. A macOS binary does not run on Linux, so it checks a Linux binary that is built with the same flags.

Compare the speed, the memory, and the size with `main` (in the root of the repository):

```sh
pnpm run compare --target binary --set tiny,medium,large
```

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
