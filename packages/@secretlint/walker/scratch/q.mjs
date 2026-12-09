import picomatch from "picomatch";
const cases = JSON.parse(process.argv[2]);
for (const [p, s] of cases)
    console.log(JSON.stringify(p).padEnd(18), JSON.stringify(s).padEnd(10), picomatch(p, { dot: true })(s));
