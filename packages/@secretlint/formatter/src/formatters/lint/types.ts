import type {
    SecretLintFormatterGetSource,
    SecretLintSourceNodeLocation,
    SecretLintSourceNodeRange,
} from "@secretlint/types";

/**
 * The severity of a message as a number.
 * It is the same as the severity of textlint, because these formatters are ported from textlint.
 *
 * - 1: warning
 * - 2: error
 * - 3: info
 *
 * secretlint passes `0` for "info", and the formatters treat an unknown number as warning.
 */
export type LintMessageSeverity = number;
/**
 * A message for the formatters in this directory.
 * It is created from SecretLintCoreResultMessage.
 */
export type LintMessage = {
    ruleId: string;
    message: string;
    /**
     * start with 1
     */
    line: number;
    /**
     * start with 0
     */
    column: number;
    range: SecretLintSourceNodeRange;
    loc: SecretLintSourceNodeLocation;
    severity: LintMessageSeverity;
};
export type LintResult = {
    filePath: string;
    messages: LintMessage[];
};
export type LintFormatterOptions = {
    /**
     * Default: true
     */
    color?: boolean;
    /**
     * Get the content of the linted source by `filePath` of the result
     */
    getSource?: SecretLintFormatterGetSource;
    /**
     * If it is `false`, the secrets in the lines of the source are not masked.
     * Default: true
     */
    maskSecrets?: boolean;
};
export type LintFormatter = (results: LintResult[], options: LintFormatterOptions) => string;
