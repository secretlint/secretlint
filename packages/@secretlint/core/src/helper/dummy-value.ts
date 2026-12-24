/**
 * A run of this length does not happen in a random value: with 10 kinds of characters, the chance that a character
 * starts such a run is about 1 / 5^15.
 */
const MIN_RUN_LENGTH = 16;
/**
 * A long secret, such as a private key, can have a run of zeros in its structure.
 * So the run has to be at least this part of the value.
 */
const MIN_RUN_RATIO = 1 / 4;
const HYPHEN = 0x2d;
/**
 * A URL with a user or a password. The run can be in its host, and the password can still be a secret:
 * `postgres://app:<password>@db.xxxxxxxxxxxxxxxxxxxx.example.com`
 */
const URL_WITH_CREDENTIALS = /:\/\/[^/?#]*@/;

/**
 * The sequences that people type to fill a value. When they reach the end, they start again.
 */
const SEQUENCES = [
    "0123456789".repeat(2),
    "123456789".repeat(2),
    "0123456789abcdef".repeat(2),
    "1234567890abcdef".repeat(2),
    "abcdefghijklmnopqrstuvwxyz".repeat(2),
    "abcdefghijklmnopqrstuvwxyz0123456789",
    "abcdefghijklmnopqrstuvwxyz1234567890",
];
const CODE_SIZE = 128;
/**
 * `CONTINUES_RUN[previous * CODE_SIZE + code] === 1` if the character is the same as the one before it,
 * or comes after it in one of the sequences. The case of the letters is ignored.
 */
const CONTINUES_RUN = new Uint8Array(CODE_SIZE * CODE_SIZE);
const setContinuesRun = (previous: string, next: string) => {
    for (const a of [previous, previous.toUpperCase()]) {
        for (const b of [next, next.toUpperCase()]) {
            CONTINUES_RUN[a.charCodeAt(0) * CODE_SIZE + b.charCodeAt(0)] = 1;
        }
    }
};
for (let code = 0; code < CODE_SIZE; code++) {
    const character = String.fromCharCode(code).toLowerCase();
    setContinuesRun(character, character);
}
for (const sequence of SEQUENCES) {
    for (let i = 1; i < sequence.length; i++) {
        setContinuesRun(sequence.charAt(i - 1), sequence.charAt(i));
    }
}

/**
 * Return true if the value has a long run in which each character is the same as the one before it, or the next one:
 * `xai-XXXXXXXXXXXXXXXXXXXX`, `glpat-0123456789abcdefghij`.
 * It is a dummy value in a document or a test, and not a secret.
 * Hyphens are not counted, because a format can have them in its random part:
 * `xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx` is a run of 32 characters.
 * A URL with credentials is not a dummy value: the rules for it check the password by themselves.
 */
export const isDummyValue = (value: string): boolean => {
    let longestRun = 0;
    let run = 0;
    let length = 0;
    let previous = HYPHEN;
    for (let i = 0; i < value.length; i++) {
        const code = value.charCodeAt(i);
        if (code === HYPHEN) {
            continue;
        }
        length++;
        const continuesRun =
            code === previous || (code < CODE_SIZE && CONTINUES_RUN[previous * CODE_SIZE + code] === 1);
        run = continuesRun ? run + 1 : 1;
        previous = code;
        if (run > longestRun) {
            longestRun = run;
        }
    }
    return longestRun >= MIN_RUN_LENGTH && longestRun >= length * MIN_RUN_RATIO && !URL_WITH_CREDENTIALS.test(value);
};
