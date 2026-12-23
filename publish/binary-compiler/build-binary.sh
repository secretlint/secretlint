#!/usr/bin/env bash
set -euo pipefail
# Build the single-executable binary for the platform that this script runs on.
# bun compiles the TypeScript sources to machine code (--aot), and it can not do it for another platform.
# So the release workflow runs this script on each platform.
# https://bun.com/docs/compiler/aot

distDir="dist"
binaryName="secretlint"
# jq for Windows can end a line with CRLF
secretlintVersion=$(jq -r .version ../../package.json | tr -d '\r')
platform=$(bash platform.sh)
rm -rf $distDir

echo "Building for ${platform}"
# secretlint-{version}-{platform}. bun adds .exe on Windows
outputFilePath="${distDir}/${binaryName}-${secretlintVersion}-${platform}"
# src/keyword-scan-worker.ts is the worker thread of @secretlint/node. It is the second entry,
# so the binary has it as a file next to the main entry, where @secretlint/node looks for it
# --aot: compile to machine code. The "aot" condition of `exports` in package.json gives the TypeScript source of each package
# --aot-allow-code-from-disk: a config file in JavaScript/TypeScript and the rules in node_modules are loaded at run time
# --root: the directory of the repository. Without it, the bundled packages are outside of the root,
#         and the path to resolve a rule in node_modules is wrong
# --env=inline: inline all environment variables at compile time
SECRETLINT_VERSION="$secretlintVersion" bun build --compile --aot --aot-allow-code-from-disk --root ../.. --env=inline --outfile "$outputFilePath" src/entry.ts src/keyword-scan-worker.ts

# clean up ".*.bun-build" file
# https://github.com/oven-sh/bun/issues/14020
find . -name "*.bun-build" -exec rm -f {} \;
