import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { registerFallbackResolveHook } from "@secretlint/resolver";

const ownPackageJsonPath = fs.realpathSync(fileURLToPath(new URL("../package.json", import.meta.url)));

const tryResolveFrom = (parentPath: string, specifier: string): string | undefined => {
    try {
        return createRequire(parentPath).resolve(specifier);
    } catch {
        return undefined;
    }
};

/**
 * Does the user install this secretlint in the place of `parentPath`?
 * NODE_PATH can have a directory that is not related to this secretlint, and its packages must not run.
 */
const hasThisSecretlint = (parentPath: string): boolean => {
    const packageJsonPath = tryResolveFrom(parentPath, "secretlint/package.json");
    return packageJsonPath !== undefined && fs.realpathSync(packageJsonPath) === ownPackageJsonPath;
};

/**
 * The script that pnpm creates in `node_modules/.bin` starts the file in the global virtual store,
 * so the path of the command does not have the place of the project.
 * The script puts `<project>/node_modules/.pnpm/node_modules` in NODE_PATH, and `<project>/node_modules` is found from it.
 */
const getInstalledPlacesFromNodePath = (nodePath: string): string[] => {
    return nodePath
        .split(path.delimiter)
        .filter((directory) => path.isAbsolute(directory))
        .map((directory) => path.join(directory, "noop.js"))
        .filter(hasThisSecretlint);
};

/**
 * Look for packages from the place where the user installed secretlint too,
 * when they are not found from the place of the files of secretlint.
 *
 * Node.js uses the real path of a module to look for packages. A package manager can put a symbolic link to secretlint
 * next to the rule packages, and the files of secretlint in another place (e.g. `pnpm add --global secretlint,<rule>`).
 * `commandPath` still has the path of the link.
 * @param commandPath the path that the user started. It is `process.argv[1]`, which Node.js does not resolve to the real path
 * @param nodePath the value of the NODE_PATH environment variable
 */
export const registerCommandResolver = (commandPath: string, nodePath: string = "") => {
    let places: string[] | undefined;
    registerFallbackResolveHook((specifier) => {
        places ??= [commandPath, ...getInstalledPlacesFromNodePath(nodePath)];
        for (const place of places) {
            const url = tryResolveFrom(place, specifier);
            if (url) {
                return { url };
            }
        }
        return undefined;
    });
};
