// The JavaScript side of the WebAssembly module: lintSource() and applyMask() of @secretlint/core for built-in rules.
const encoder = new TextEncoder();
const decoder = new TextDecoder("utf-8", { ignoreBOM: true });

export const createLinter = async (source, { config, locale = "en", maskSecrets = false }) => {
    const { instance } = await WebAssembly.instantiateStreaming(source, {});
    const wasm = instance.exports;
    wasm.__wasm_call_ctors?.();
    // One block of memory for the text, the path and the result. It grows as needed
    let buffer = 0;
    let size = 0;
    const reserve = (n) => {
        if (n <= size) return;
        if (buffer) wasm.blood_free(buffer, size);
        size = Math.max(n, size * 2);
        buffer = wasm.blood_alloc(size, 16) >>> 0;
        if (!buffer) throw new Error("out of memory");
    };
    const write = (text, at) => {
        const target = new Uint8Array(wasm.memory.buffer, buffer + at, size - at);
        if (typeof text === "string") return encoder.encodeInto(text, target).written;
        target.set(text);
        return text.length;
    };
    const read = (at, n) => new Uint8Array(wasm.memory.buffer, buffer + at, n);
    // `call` writes the result after the input. It is called again if the result does not fit
    let resultSize = 65536;
    const run = (inputSize, call) => {
        for (;;) {
            reserve(inputSize + 8 + resultSize);
            const { at, length } = call();
            if (length <= size - at) return read(at, length);
            resultSize = length;
        }
    };
    const configText = JSON.stringify(config);
    reserve((configText.length + locale.length) * 3 + 65536);
    const c = write(configText, 0);
    const l = write(locale, c);
    const handle = wasm.sl_open(buffer, c, buffer + c, l, buffer + c + l, size - c - l);
    if (handle === 0n) {
        const n = new DataView(wasm.memory.buffer).getUint32(buffer + c + l, true);
        throw new Error(decoder.decode(read(c + l + 4, n)));
    }
    return {
        /** `content` is a string, or bytes for a binary file */
        lintSource({ content, filePath, contentType = "text" }) {
            const binary = contentType === "binary";
            const text = run((content.length + filePath.length) * 3, () => {
                const n = write(content, 0);
                const p = write(filePath, n);
                const at = n + p;
                const options = (binary ? 1 : 0) | (maskSecrets ? 2 : 0);
                return {
                    at,
                    length: wasm.sl_lint(handle, buffer, n, buffer + n, p, options, buffer + at, size - at) >>> 0,
                };
            });
            const result = JSON.parse(decoder.decode(text));
            if (result.error !== undefined) throw new Error(result.error);
            return result;
        },
        /** Replace the values that the messages report with `*` */
        applyMask(content, messages) {
            const masked = run(content.length * 3 + messages.length * 8 + 4, () => {
                const n = write(content, 0);
                const r = (buffer + n + 3) & ~3;
                new Uint32Array(wasm.memory.buffer, r, messages.length * 2).set(messages.flatMap((m) => m.range));
                const at = r - buffer + messages.length * 8;
                return { at, length: wasm.sl_mask(buffer, n, r, messages.length * 2, buffer + at, size - at) >>> 0 };
            });
            return typeof content === "string" ? decoder.decode(masked) : masked.slice();
        },
        close: () => wasm.sl_close(handle),
    };
};
