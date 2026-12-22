/**
 * Return a function that calls `create` at the first call, and returns the same value after that.
 */
export const lazy = <T extends object>(create: () => T): (() => T) => {
    let value: T | undefined;
    return () => (value ??= create());
};
