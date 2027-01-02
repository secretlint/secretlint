import path from "node:path";

/**
 * Remove `prefix` from `text`.
 */
export const removePrefixFromPackageName = (prefixList: string[], packageName: string) => {
    for (const prefix of prefixList) {
        // @scope/name -> @scope/name
        // @scope/textlint-rule-name -> @scope/name
        if (packageName.charAt(0) === "@") {
            const [namespace, name] = packageName.split("/");
            if (name.startsWith(prefix)) {
                return `${namespace}/${name.slice(prefix.length)}`;
            }
        }
        // name -> name
        // textlint-rule-name -> name
        else if (packageName.startsWith(prefix)) {
            return packageName.slice(prefix.length);
        }
    }
    // No match
    return packageName;
};

/**
 * Create full package name and return
 * @param {string} prefix
 * @param {string} name
 * @returns {string}
 */
export const createFullPackageName = (prefix: string, name: string): string => {
    if (name.charAt(0) === "@") {
        const scopedPackageNameRegex = new RegExp(`^${prefix}(-|$)`);
        // if @scope/<name> -> @scope/<prefix><name>
        if (!scopedPackageNameRegex.test(name.split("/")[1])) {
            /*
             * for scoped packages, insert the textlint-rule after the first / unless
             * the path is already @scope/<name> or @scope/textlint-rule-<name>
             */
            return name.replace(/^@([^/]+)\/(.*)$/, `@$1/${prefix}$2`);
        }
    }
    return `${prefix}${name}`;
};

/**
 * Return true if the rule id is written as a path or a URL, not as the name of an installed package.
 * `..` is checked in every segment, because Node.js resolves `name/../../file.js` to a file outside of `node_modules`.
 * The separators of Windows are checked on every platform, so an id has the same result on all of them.
 * A path inside a package, such as `package/rules/a.js`, is not a path in this meaning.
 */
export const isPathLikeRuleId = (id: string): boolean => {
    // path.win32.isAbsolute() is also true for "/file.js"
    if (path.win32.isAbsolute(id)) {
        return true;
    }
    // "file:///file.js", and "C:file.js"
    if (/^[a-z][a-z0-9+.-]*:/i.test(id)) {
        return true;
    }
    return id.split(/[\\/]/).some((segment) => segment === "." || segment === "..");
};
