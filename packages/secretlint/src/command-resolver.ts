import { createRequire } from "node:module";
import { registerFallbackResolveHook } from "@secretlint/resolver";

/**
 * Look for packages from the place of the command too, when they are not found from the place of the files of secretlint.
 *
 * Node.js uses the real path of a module to look for packages. A package manager can put a symbolic link to secretlint
 * next to the rule packages, and the files of secretlint in another place (e.g. `pnpm add --global secretlint,<rule>`).
 * `commandPath` still has the path of the link.
 * @param commandPath the path that the user started. It is `process.argv[1]`, which Node.js does not resolve to the real path
 */
export const registerCommandResolver = (commandPath: string) => {
    const commandRequire = createRequire(commandPath);
    registerFallbackResolveHook((specifier) => ({ url: commandRequire.resolve(specifier) }));
};
