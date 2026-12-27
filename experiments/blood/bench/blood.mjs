import { createLinter } from "/home/user/w2/ws/wasm/index.mjs";
globalThis.bloodR = (o) =>
    createLinter(fetch("/sl.wasm"), {
        ...o,
        config: { rules: [{ id: "@secretlint/secretlint-rule-preset-recommend" }] },
    });
globalThis.bloodC = (o) =>
    createLinter(fetch("/sl.wasm"), { ...o, config: { rules: [{ id: "@secretlint/secretlint-rule-preset-canary" }] } });
globalThis.bloodAny = (o) => createLinter(fetch("/sl.wasm"), o);
