// A fuzz target of Jazzer.js: `pnpm run fuzz` runs it. See README.md in this directory.
import { compileGitignore, foldName } from "../module/gitignore.js";

const same = (left, right) => left.ignored === right.ignored && left.unignored === right.unignored;

/**
 * The input is a path in the first line, and the content of an ignore file in the next lines.
 * For any input:
 * - the content is compiled and the path is tested without an error, within the time limit of the run
 * - testing an entry of a directory gives the result of testing its path, for a file and for a directory,
 *   with and without `ignoreCase`
 * @param {Buffer} data
 */
export function fuzz(data) {
    const text = data.toString("utf8");
    const end = text.indexOf("\n");
    const rawPath = end === -1 ? text : text.slice(0, end);
    const content = end === -1 ? "" : text.slice(end + 1);
    const names = rawPath.split("/").filter((name) => name !== "");
    for (const ignoreCase of [false, true]) {
        const matcher = compileGitignore([content], { ignoreCase });
        matcher.test(rawPath);
        if (names.length === 0) continue;
        const name = names.at(-1);
        const directories = names.slice(0, -1);
        const relDir = directories.map((directory) => `${directory}/`).join("");
        for (const isDirectory of [false, true]) {
            const expected = matcher.test(`${relDir}${name}${isDirectory ? "/" : ""}`);
            const direct = matcher.testEntry(
                matcher.forDirectory(foldName(relDir, ignoreCase)),
                foldName(name, ignoreCase),
                isDirectory,
            );
            let rules = matcher.forDirectory("");
            for (const directory of directories)
                rules = matcher.forSubdirectory(rules, foldName(directory, ignoreCase));
            const stepped = matcher.testEntry(rules, foldName(name, ignoreCase), isDirectory);
            if (!same(direct, expected) || !same(stepped, expected)) {
                throw new Error(
                    `the path: ${JSON.stringify(expected)}, the entry: ${JSON.stringify(direct)}, ` +
                        `the entry name by name: ${JSON.stringify(stepped)}\n` +
                        `rules: ${JSON.stringify(content)}\npath: ${JSON.stringify(rawPath)}\n` +
                        `ignoreCase: ${ignoreCase}, isDirectory: ${isDirectory}`,
                );
            }
        }
    }
}
