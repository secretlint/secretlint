/**
 * A run of this length does not happen in a random value: with 16 kinds of characters, the chance that a character
 * starts such a run is 1 / 16^15.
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
 * Return true if the value has a long run of one character, such as `xai-XXXXXXXXXXXXXXXXXXXX`.
 * It is a dummy value in a document or a test, and not a secret.
 * Hyphens are not counted, because a format can have them in its random part:
 * `xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx` is a run of 32 characters.
 * A URL with credentials is not a dummy value: the rules for it check the password by themselves.
 */
export const hasLongRunOfCharacter = (value: string): boolean => {
    let longestRun = 0;
    let run = 0;
    let length = 0;
    let previousCode = -1;
    for (let i = 0; i < value.length; i++) {
        const code = value.charCodeAt(i);
        if (code === HYPHEN) {
            continue;
        }
        length++;
        run = code === previousCode ? run + 1 : 1;
        previousCode = code;
        if (run > longestRun) {
            longestRun = run;
        }
    }
    return longestRun >= MIN_RUN_LENGTH && longestRun >= length * MIN_RUN_RATIO && !URL_WITH_CREDENTIALS.test(value);
};
