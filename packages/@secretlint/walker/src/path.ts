import nodePath from "node:path";

/**
 * The functions of `node:path` for the paths of the walker.
 *
 * A path that is not valid UTF-8 has lone surrogates (see `file-name.ts`). `node:path` of Bun, which the binary of
 * Secretlint uses, replaces them with U+FFFD. So they are other characters, which are valid, while the function runs.
 */
const STAND_IN_START = 0x10ff00;
const ESCAPED_BYTE = /[\u{DC80}-\u{DCFF}]/gu;
const STAND_IN = /[\u{10FF80}-\u{10FFFF}]/gu;
const toStandIn = (value: string): string =>
    value.replace(ESCAPED_BYTE, (character) => String.fromCodePoint(STAND_IN_START + (character.charCodeAt(0) & 0xff)));
const fromStandIn = (value: string): string =>
    value.replace(STAND_IN, (character) =>
        String.fromCharCode(0xdc00 + ((character.codePointAt(0) as number) - STAND_IN_START)),
    );

const keepBytes =
    <Args extends string[]>(fn: (...args: Args) => string) =>
    (...args: Args): string =>
        args.every((arg) => arg.isWellFormed()) ? fn(...args) : fromStandIn(fn(...(args.map(toStandIn) as Args)));

export default {
    sep: nodePath.sep,
    isAbsolute: nodePath.isAbsolute,
    parse: nodePath.parse,
    join: keepBytes(nodePath.join),
    resolve: keepBytes(nodePath.resolve),
    relative: keepBytes(nodePath.relative),
    dirname: keepBytes(nodePath.dirname),
    basename: keepBytes((filePath: string) => nodePath.basename(filePath)),
};
