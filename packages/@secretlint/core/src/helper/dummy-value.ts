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

const isDigit = (code: number) => code >= 0x30 && code <= 0x39;
const isLowerLetter = (code: number) => code >= 0x61 && code <= 0x7a;
const toLowerCode = (code: number) => (code >= 0x41 && code <= 0x5a ? code + 0x20 : code);
/**
 * Return true if a person who types a sequence writes `code` after `previous`: the next digit or letter,
 * or the start of the digits or the letters after the last one (`9`, `0` after it, `z`, and `f` of hexadecimal digits).
 * The codes are of lower case letters.
 */
const isNextInSequence = (previous: number, code: number): boolean => {
    if (code === previous + 1) {
        return (isDigit(previous) && isDigit(code)) || (isLowerLetter(previous) && isLowerLetter(code));
    }
    switch (previous) {
        case 0x39: // 9
        case 0x7a: // z
            return code === 0x30 || code === 0x31 || code === 0x61; // 0, 1, a
        case 0x30: // 0, as in `1234567890abcdef`
            return code === 0x61; // a
        case 0x66: // f
            return code === 0x30 || code === 0x31; // 0, 1
        default:
            return false;
    }
};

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
    let previous = -1;
    for (let i = 0; i < value.length; i++) {
        const code = toLowerCode(value.charCodeAt(i));
        if (code === HYPHEN) {
            continue;
        }
        length++;
        run = code === previous || isNextInSequence(previous, code) ? run + 1 : 1;
        previous = code;
        if (run > longestRun) {
            longestRun = run;
        }
    }
    return longestRun >= MIN_RUN_LENGTH && longestRun >= length * MIN_RUN_RATIO && !URL_WITH_CREDENTIALS.test(value);
};
