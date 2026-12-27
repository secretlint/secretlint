// Builds secretlint as a Bun AOT binary without the parts of Bun that it does not use.
// The source of secretlint is not changed. The binary can not load rules, formatters, and configs in JavaScript from disk, as the Blood build.
// Run it in publish/binary-compiler of secretlint with Bun 1.5.0: bun build-bun-aot-trimmed.ts OUTFILE
const outfile = process.argv[2];
const remove =
    `archive, brotli, bun-info, bun-jsc, bundled-root-certs, bundler, check, cli, color, cookie, create, cron, csrf, dialogs, diff, dns, execve, fetch, ffi, fmt, fs-router, glob, hash, html-rewriter, http2, http3, image, inspector, install, interpreter, intl-segmenter, ipc, jit, json5, jsonc, jsonl, lint, macros, markdown, mmap, module-graph, native-addons, node-vm, open-in-editor, password, plugin, process-report, profiler, redis, reload, repl, run, s3, secrets, semver, serve, shadow-realm, shell, sockets, source-maps, spawn, sql, sqlite, temporal, terminal, test, toml, udp, upgrade, url-pattern, webassembly, websocket, webview, xml, yaml`.split(
        /,\s*/,
    );

const result = await Bun.build({
    entrypoints: ["src/entry.ts", "src/keyword-scan-worker.ts"],
    root: "../..",
    target: "bun",
    env: "inline",
    compile: { target: "bun-linux-x64", outfile, aot: true, trim: { remove } },
});
for (const log of result.logs) console.log(String(log));
