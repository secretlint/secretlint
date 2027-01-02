import type { SecretLintCoreResult } from "./SecretLintCore.js";

/**
 * Get the content of the linted source by `filePath` of the result.
 *
 * The result does not have the content of the source.
 * A formatter that needs the content gets it from this function.
 * It returns `undefined` if the content is not available.
 * For example, the content is binary, or the caller does not keep the content of the file.
 * `@secretlint/node` keeps the content of the files that have messages.
 * It keeps the content of all files only for "mask-result" formatter.
 */
export type SecretLintFormatterGetSource = (filePath: string) => string | undefined;
export type SecretLintFormatterOptions = {
    /**
     * Default: true
     */
    color?: boolean;
    /**
     * Get the content of the linted source.
     * It is `undefined` if the caller does not provide the content.
     */
    getSource?: SecretLintFormatterGetSource;
    /**
     * If it is `false`, show the secrets in the lines of the linted source as they are.
     * The messages are already masked by the lint, and this option does not change them.
     * A formatter that outputs the content from `getSource` masks the ranges of the messages unless it is `false`.
     * Default: true
     */
    maskSecrets?: boolean;
};
export type SecretLintFormatter = (
    results: SecretLintCoreResult[],
    formatterConfig: SecretLintFormatterOptions,
) => string;
