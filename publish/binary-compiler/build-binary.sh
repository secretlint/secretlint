#!/usr/bin/env bash
set -euo pipefail
# Build the single-executable binary.
#
#   build-binary.sh                                      build for the platform that this script runs on
#   build-binary.sh --no-aot [platform...]               build with a JIT compiler instead of AOT, also for other platforms
#
# By default, bun compiles the TypeScript sources to machine code (--aot), and it can not do it for another platform.
# So the release workflow runs this script on Linux and Windows machines for their binaries.
# The macOS binaries are built with --no-aot on Linux, so the release does not wait for a macOS runner.
# https://bun.com/docs/compiler/aot
# https://bun.com/docs/compiler/executables#cross-compile-to-other-platforms

distDir="dist"
binaryName="secretlint"
# jq for Windows can end a line with CRLF
secretlintVersion=$(jq -r .version ../../package.json | tr -d '\r')
hostPlatform=$(bash platform.sh)

aot=true
if [ "${1:-}" = "--no-aot" ]; then
    aot=false
    shift
fi
platforms=("$@")
if [ "${#platforms[@]}" -eq 0 ]; then
    platforms=("$hostPlatform")
fi

# --aot: compile to machine code. The "aot" condition of `exports` in package.json gives the TypeScript source of each package
# --aot-allow-code-from-disk: a config file in JavaScript/TypeScript and the rules in node_modules are loaded at run time
# --root: the directory of the repository. Without it, the bundled packages are outside of the root,
#         and the path to resolve a rule in node_modules is wrong
aotFlags=(--aot --aot-allow-code-from-disk --root ../..)
# These flags make the JIT binary load the same files at run time as the AOT binary:
# package.json to find the rules in node_modules, but not .env and bunfig.toml of the linted directory.
# No --root here: with it, the JIT binary does not find the worker thread
jitFlags=(--compile-autoload-package-json --no-compile-autoload-dotenv --no-compile-autoload-bunfig)

rm -rf $distDir
for platform in "${platforms[@]}"; do
    if [ "$aot" = true ]; then
        if [ "$platform" != "$hostPlatform" ]; then
            echo "Can not compile ahead of time for ${platform} on ${hostPlatform}. Use --no-aot" >&2
            exit 1
        fi
        modeFlags=("${aotFlags[@]}")
    else
        modeFlags=("${jitFlags[@]}")
    fi
    echo "Building for ${platform} (aot: ${aot})"
    # secretlint-{version}-{platform}. bun adds .exe on Windows
    outputFilePath="${distDir}/${binaryName}-${secretlintVersion}-${platform}"
    # src/keyword-scan-worker.ts is the worker thread of @secretlint/node. It is the second entry,
    # so the binary has it as a file next to the main entry, where @secretlint/node looks for it
    # --env=inline: inline all environment variables at compile time
    SECRETLINT_VERSION="$secretlintVersion" bun build --compile "${modeFlags[@]}" --target "bun-${platform}" --env=inline --outfile "$outputFilePath" src/entry.ts src/keyword-scan-worker.ts
done

# clean up ".*.bun-build" file
# https://github.com/oven-sh/bun/issues/14020
find . -name "*.bun-build" -exec rm -f {} \;
