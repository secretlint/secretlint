#!/usr/bin/env bash
set -euo pipefail
# jq for Windows can end a line with CRLF
CURRENT_VERSION=$(jq -r .version ../../package.json | tr -d '\r')
PLATFORM=$(bash platform.sh)
EXE=""
if [[ "$PLATFORM" == windows-* ]]; then
    EXE=".exe"
fi

TMP_DIR=$(mktemp -d)
# A rule package as it is published to npm. It is not in the binary, and it is used in the test of rules in node_modules
(cd ../../packages/@secretlint/secretlint-rule-no-dotenv && pnpm pack --pack-destination "$TMP_DIR" >/dev/null)
# move binary to tmp
cp "./dist/secretlint-${CURRENT_VERSION}-${PLATFORM}${EXE}" "${TMP_DIR}/secretlint${EXE}"
cd ${TMP_DIR}
# init
./secretlint --init
# --init should not overwrite an existing config
CONFIG_BEFORE=$(cat .secretlintrc.json)
set +e
INIT_STDERR=$(./secretlint --init 2>&1 >/dev/null)
INIT_STATUS=$?
set -e
if [ "$INIT_STATUS" -ne 1 ] || [ "$INIT_STDERR" != "secretlint config file is already existed." ]; then
    echo "❌ --init with an existing config should exit 1 with an error (status: $INIT_STATUS, stderr: $INIT_STDERR)"
    exit 1
fi
if [ "$(cat .secretlintrc.json)" != "$CONFIG_BEFORE" ]; then
    echo "❌ --init modified an existing config"
    exit 1
fi
# --init should respect --cwd
mkdir init-target
./secretlint --init --cwd init-target
if [ ! -f init-target/.secretlintrc.json ]; then
    echo "❌ --init --cwd did not create config in the target directory"
    exit 1
fi
if [ "$(cat .secretlintrc.json)" != "$CONFIG_BEFORE" ]; then
    echo "❌ --init --cwd modified the config in the current directory"
    exit 1
fi
rm -rf init-target
# Run the dist binary
./secretlint --version
# Test that version matches expected version
VERSION_OUTPUT=$(./secretlint --version)
if [ "$VERSION_OUTPUT" = "$CURRENT_VERSION" ]; then
    echo "✅ Version check passed: $VERSION_OUTPUT"
else
    echo "❌ Version mismatch - expected: $CURRENT_VERSION, got: $VERSION_OUTPUT"
    exit 1
fi
./secretlint --help
# run "**/*" test
# This step hung in CI a few times (the cause is not known yet).
# Stop it after 120 seconds and print the debug log and the state of its threads, to show where it waits.
# The logs are outside of the current directory, so "**/*" does not lint them
LINT_ALL_LOG_DIR=$(mktemp -d)
set +e
DEBUG=secretlint,@secretlint/node,@secretlint/core ./secretlint "**/*" >"$LINT_ALL_LOG_DIR/stdout.txt" 2>"$LINT_ALL_LOG_DIR/debug.txt" &
LINT_ALL_PID=$!
for _ in $(seq 1 120); do
    kill -0 "$LINT_ALL_PID" 2>/dev/null || break
    sleep 1
done
if kill -0 "$LINT_ALL_PID" 2>/dev/null; then
    echo "❌ secretlint \"**/*\" did not end in 120 seconds"
    if [ -d "/proc/$LINT_ALL_PID/task" ]; then
        echo "Threads (name, state, wait channel):"
        for task in /proc/"$LINT_ALL_PID"/task/*; do
            echo "  $(cat "$task/comm") $(awk '/^State:/ {print $2}' "$task/status") $(cat "$task/wchan" 2>/dev/null)"
        done
    fi
    echo "Debug log (the last 100 lines):"
    tail -n 100 "$LINT_ALL_LOG_DIR/debug.txt"
    kill -9 "$LINT_ALL_PID"
    exit 1
fi
wait "$LINT_ALL_PID"
LINT_ALL_STATUS=$?
set -e
cat "$LINT_ALL_LOG_DIR/stdout.txt"
if [ "$LINT_ALL_STATUS" -ne 0 ]; then
    echo "❌ secretlint \"**/*\" failed (status: $LINT_ALL_STATUS)"
    tail -n 100 "$LINT_ALL_LOG_DIR/debug.txt"
    exit 1
fi
rm -rf "$LINT_ALL_LOG_DIR"

# Verify that large output is fully flushed before the process exits.
# mask-result outputs the whole content of the file. JSON output does not have the content.
node -e 'process.stdout.write("AWS_SECRET_ACCESS_KEY = wJalrXUtnFEMI/K7MDENG/bPxRfiCYSECRETSKEY\n" + "a".repeat(2 * 1024 * 1024))' > large-input.txt
set +e
./secretlint large-input.txt --format=mask-result | node -e '
const fs = require("node:fs");
const chunks = [];
process.stdin.on("data", (chunk) => chunks.push(chunk));
process.stdin.on("end", () => {
    const output = Buffer.concat(chunks).toString("utf8");
    const expectedSource = fs.readFileSync("large-input.txt", "utf8");
    // The secret is masked, and the length of the content is not changed
    const outputContent = output.endsWith("\n") ? output.slice(0, -1) : output;
    if (outputContent.length !== expectedSource.length || !outputContent.endsWith("a".repeat(2 * 1024 * 1024))) {
        console.error("secretlint output was truncated");
        process.exitCode = 1;
    }
});
'
pipeline_status=("${PIPESTATUS[@]}")
set -e
if [ "${pipeline_status[0]}" -ne 1 ] || [ "${pipeline_status[1]}" -ne 0 ]; then
    echo "❌ Large piped output test failed"
    exit 1
fi
rm large-input.txt

# Verify that the binary has the worker thread that scans files for keywords.
# Many large files make the scan long enough to start a worker.
# Each line has a keyword, because files without keywords can be scanned before a worker is worth starting.
mkdir many-files
node -e '
const fs = require("node:fs");
const content = "See http://example.com for more\n".repeat(10000);
for (let i = 0; i < 1200; i++) {
    fs.writeFileSync(`many-files/file-${i}.txt`, content);
}
fs.writeFileSync("many-files/secret.txt", "AWS_SECRET_ACCESS_KEY = wJalrXUtnFEMI/K7MDENG/bPxRfiCYSECRETSKEY\n");
'
set +e
DEBUG=@secretlint/node ./secretlint "many-files/**/*" >worker-stdout.txt 2>worker-stderr.txt
WORKER_STATUS=$?
set -e
if [ "$WORKER_STATUS" -ne 1 ] || ! grep -q "secret.txt" worker-stdout.txt; then
    echo "❌ The lint with a keyword scan worker did not report the secret (status: $WORKER_STATUS)"
    exit 1
fi
if grep -q "keyword scan worker error\|keyword scan worker can not start" worker-stderr.txt; then
    echo "❌ The keyword scan worker failed in the binary"
    grep -m 3 "keyword scan worker" worker-stderr.txt
    exit 1
fi
if ! grep -qE "keyword scan workers: [1-9]" worker-stderr.txt; then
    echo "❌ The keyword scan worker did not start in the binary"
    exit 1
fi
echo "✅ Keyword scan worker check passed"
rm -rf many-files worker-stdout.txt worker-stderr.txt

# Verify that the binary loads code from the disk: rules in node_modules, and config files in JavaScript and TypeScript.
# The rule package has "exports" and a dependency, as a published ESM rule has. The other one is CommonJS
mkdir -p plugins/node_modules/secretlint-rule-esm/lib plugins/node_modules/secretlint-rule-cjs plugins/node_modules/message-dep
cd plugins
echo "hello" > input.txt
echo '{ "name": "message-dep", "version": "1.0.0", "main": "index.js" }' > node_modules/message-dep/package.json
echo 'exports.format = (name) => `found by ${name}`;' > node_modules/message-dep/index.js
echo '{ "name": "secretlint-rule-esm", "version": "1.0.0", "type": "module", "exports": { ".": { "import": "./lib/index.js", "default": "./lib/index.js" } } }' > node_modules/secretlint-rule-esm/package.json
cat > node_modules/secretlint-rule-esm/lib/index.js <<'EOF'
import path from "node:path";
import { format } from "message-dep";
export const creator = {
    meta: { id: "secretlint-rule-esm", recommended: false, type: "scanner", supportedContentTypes: ["text"] },
    messages: { FOUND: { en: (props) => format(props.name) } },
    create(context) {
        const t = context.createTranslator(this.messages);
        return {
            file(source) {
                if (path.basename(source.filePath) === "input.txt") {
                    context.report({ message: t("FOUND", { name: "esm" }), range: [0, 5] });
                }
            },
        };
    },
};
EOF
echo '{ "name": "secretlint-rule-cjs", "version": "1.0.0", "main": "index.js" }' > node_modules/secretlint-rule-cjs/package.json
cat > node_modules/secretlint-rule-cjs/index.js <<'EOF'
const { format } = require("message-dep");
exports.creator = {
    meta: { id: "secretlint-rule-cjs", recommended: false, type: "scanner", supportedContentTypes: ["text"] },
    messages: { FOUND: { en: (props) => format(props.name) } },
    create(context) {
        const t = context.createTranslator(exports.creator.messages);
        return {
            file() {
                context.report({ message: t("FOUND", { name: "cjs" }), range: [0, 5] });
            },
        };
    },
};
EOF
mkdir -p node_modules/@secretlint/secretlint-rule-no-dotenv
tar -xzf ../secretlint-secretlint-rule-no-dotenv-*.tgz --strip-components=1 -C node_modules/@secretlint/secretlint-rule-no-dotenv
echo "A=1" > .env
RULES='[{ id: "secretlint-rule-esm" }, { id: "secretlint-rule-cjs" }, { id: "@secretlint/secretlint-rule-no-dotenv" }]'
echo '{ "rules": [{ "id": "secretlint-rule-esm" }, { "id": "secretlint-rule-cjs" }, { "id": "@secretlint/secretlint-rule-no-dotenv" }] }' > config.json
echo "module.exports = { rules: $RULES };" > config.cjs
echo "const config: { rules: { id: string }[] } = { rules: $RULES }; export default config;" > config.ts
for config in config.json config.cjs config.ts; do
    set +e
    PLUGIN_OUTPUT=$(../secretlint --secretlintrc "$config" --no-maskSecrets input.txt .env 2>&1)
    PLUGIN_STATUS=$?
    set -e
    if [ "$PLUGIN_STATUS" -ne 1 ] || ! grep -q "found by esm" <<<"$PLUGIN_OUTPUT" || ! grep -q "found by cjs" <<<"$PLUGIN_OUTPUT" || ! grep -q "found .env file" <<<"$PLUGIN_OUTPUT"; then
        echo "❌ The rules in node_modules did not run with $config (status: $PLUGIN_STATUS)"
        echo "$PLUGIN_OUTPUT"
        exit 1
    fi
done
echo "✅ Rules in node_modules check passed"

# Verify that a config can not name a file as a rule. Bun resolves "./rule.cjs" from the current directory
echo 'console.log("RULE FILE IS LOADED");' > rule.cjs
for id in ./rule.cjs name/../../rule.cjs; do
    set +e
    PATH_ID_OUTPUT=$(../secretlint --secretlintrcJSON "{ \"rules\": [{ \"id\": \"$id\" }] }" input.txt 2>&1)
    PATH_ID_STATUS=$?
    set -e
    if [ "$PATH_ID_STATUS" -eq 0 ] || grep -q "RULE FILE IS LOADED" <<<"$PATH_ID_OUTPUT" || ! grep -q "should be a package name" <<<"$PATH_ID_OUTPUT"; then
        echo "❌ The path $id should be rejected as a rule id (status: $PATH_ID_STATUS)"
        echo "$PATH_ID_OUTPUT"
        exit 1
    fi
done
echo "✅ Path as a rule id check passed"
cd ..
rm -rf plugins

# Verify that the binary does not run code of the linted directory that no config names
mkdir autoload
echo 'preload = ["./preload.ts"]' > autoload/bunfig.toml
echo 'console.log("PRELOADED");' > autoload/preload.ts
echo 'DEBUG=*' > autoload/.env
AUTOLOAD_OUTPUT=$(cd autoload && ../secretlint "**/*" 2>&1)
if [ "$AUTOLOAD_OUTPUT" != "" ]; then
    echo "❌ The binary read bunfig.toml or .env of the current directory"
    echo "$AUTOLOAD_OUTPUT"
    exit 1
fi
rm -rf autoload
echo "✅ Autoload check passed"

# Verify that a fatal error exits with 2, the same as the npm package. 1 means that a secret was found
mkdir fatal-error
echo "hello" > fatal-error/input.txt
echo '{ "rules": [' > fatal-error/.secretlintrc.json
check_fatal_error() {
    local expected_message="$1"
    shift
    set +e
    FATAL_STDERR=$(cd fatal-error && ../secretlint "$@" 2>&1 >/dev/null)
    FATAL_STATUS=$?
    set -e
    if [ "$FATAL_STATUS" -ne 2 ] || ! grep -q "$expected_message" <<<"$FATAL_STDERR"; then
        echo "❌ secretlint $* should exit with 2 and show \"$expected_message\" (status: $FATAL_STATUS)"
        echo "$FATAL_STDERR"
        exit 1
    fi
}
check_fatal_error "Cannot read config file" input.txt
check_fatal_error "Unknown option" --unknown-option
check_fatal_error "ENOENT" --init --cwd not-found
rm -rf fatal-error
echo "✅ Exit status of a fatal error check passed"

# Verify the bundled formatter
echo "hello" > input.txt
SARIF_VERSION=$(./secretlint input.txt --format @secretlint/secretlint-formatter-sarif | jq -r .version | tr -d '\r')
if [ "$SARIF_VERSION" != "2.1.0" ]; then
    echo "❌ The SARIF formatter did not output SARIF (version: $SARIF_VERSION)"
    exit 1
fi
echo "✅ SARIF formatter check passed"
