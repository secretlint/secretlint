import picomatch from "picomatch";
for (const p of process.argv.slice(2)) {
    try {
        console.log(JSON.stringify(p).padEnd(22), picomatch.makeRe(p, { dot: true }).source);
    } catch (e) {
        console.log(p, "ERR", e.message);
    }
}
