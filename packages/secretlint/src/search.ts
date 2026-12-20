import { readFile } from "node:fs/promises";
import path from "node:path";
import { walk } from "@secretlint/walker";
import debug0 from "debug";

const debug = debug0("secretlint");

// Patterns are written WITHOUT a trailing `/**` so the walker prunes the
// directory itself (not just its contents). With `**/foo/**` the walker
// would still readdir `foo/` and check each child individually.
//
// Ignore rules (gitignore semantics) do not expand braces, so the
// `.secretlintrc.{json,yaml,yml,js,cjs,ts}` variants are listed individually
// rather than as a single brace pattern.
/**
 * Directories that are never searched, at any depth, also outside `cwd` and in a path given directly.
 * They are names and not rules from `cwd`, so `../shared/node_modules` is skipped too.
 */
const SKIP_DIRECTORY_NAMES = [".git", "node_modules"];
const DEFAULT_IGNORE_PATTERNS = [
    "**/.secretlintrc",
    "**/.secretlintrc.json",
    "**/.secretlintrc.yaml",
    "**/.secretlintrc.yml",
    "**/.secretlintrc.js",
    "**/.secretlintrc.cjs",
    "**/.secretlintrc.ts",
    "**/.secretlintignore*",
];

/**
 * The ignore rules are matched case-insensitively on every OS, like Git with `core.ignoreCase=true`.
 * Git itself decides it by the file system (`git init` sets `core.ignoreCase` to true on macOS and Windows).
 * Case-insensitive matching ignores every file that case-sensitive matching ignores,
 * so it reports the fewest secrets in the files that the user meant to ignore, and the result is the same on every OS.
 */
const IGNORE_CASE = true;

// Looked up in every directory the walker visits, like `.gitignore`.
const DEFAULT_IGNORE_FILE_NAME = ".secretlintignore";

/**
 * Read the ignore file at `ignoreFilePath` (resolved from `cwd`) and return its lines.
 * The lines are matched from `cwd`. `!` in them includes again only what the same file ignores.
 * A missing file is reported on stderr instead of being skipped silently, because the user named it.
 * Any other error is thrown: linting without the rules that the user gave would report the files
 * that the user meant to leave out.
 */
const readIgnoreFileRules = async (ignoreFilePath: string, cwd: string): Promise<string[]> => {
    const absolutePath = path.resolve(cwd, ignoreFilePath);
    try {
        const content = await readFile(absolutePath, "utf8");
        return content.split(/\r?\n/);
    } catch (error) {
        if ((error as NodeJS.ErrnoException).code === "ENOENT") {
            console.warn(`secretlint: ignore file not found: ${absolutePath}`);
            return [];
        }
        throw new Error(`Failed to read ignore file: ${absolutePath}`, { cause: error });
    }
};

export type SearchFilesOptions = {
    cwd: string;
    /**
     * Ignore file to read in addition to `.secretlintignore` in each directory.
     * A relative path is resolved from `cwd`, and its rules are matched from `cwd`.
     * A path is ignored if this file, `.secretlintignore`, `.gitignore`, or the built-in patterns ignore it.
     */
    ignoreFilePath?: string;
    noGlob?: boolean;
    respectGitignore?: boolean;
};

/**
 * Search files matching the given patterns under `options.cwd`.
 * Always honours DEFAULT_IGNORE_PATTERNS. When `respectGitignore` is true
 * (default), nested `.gitignore` files are respected with Git semantics.
 *
 * Symlinks encountered while walking are not followed, like Prettier,
 * gitleaks, and ripgrep. A symlink passed explicitly as a pattern is
 * still resolved and scanned.
 *
 * Patterns are interpreted as globs by default. To pass a literal path —
 * for example a file whose name contains glob special characters such as
 * `[`, `(`, `{`, or `?` — set `noGlob: true` (CLI: `--no-glob`).
 */
export const searchFiles = async (patterns: string[], options: SearchFilesOptions) => {
    // Each kind of ignore file decides by itself, and a path is ignored if any kind ignores it:
    // `!` in `.gitignore` does not include again what `.secretlintignore` or the given file ignores.
    const ignoreFileNames: string[] = [DEFAULT_IGNORE_FILE_NAME];
    if (options.respectGitignore !== false) ignoreFileNames.push(".gitignore");
    // The built-in rules and the rules of the given file are matched from `cwd`, each set by itself
    const ignoreRules: string[][] = [DEFAULT_IGNORE_PATTERNS];
    if (options.ignoreFilePath) ignoreRules.push(await readIgnoreFileRules(options.ignoreFilePath, options.cwd));

    debug("search patterns: %o", patterns);
    debug("search DEFAULT_IGNORE_PATTERNS: %o", DEFAULT_IGNORE_PATTERNS);
    debug("search ignoreFileNames: %o", ignoreFileNames);
    debug("search ignoreRules: %o", ignoreRules);

    const items = await walk({
        cwd: options.cwd,
        patterns,
        ignoreFileNames,
        ignoreRules,
        skipDirectoryNames: SKIP_DIRECTORY_NAMES,
        noGlob: options.noGlob,
        // A secret is often in a dotfile such as `.env`, so `**/*` selects dotfiles too
        dot: true,
        followSymlinks: false,
        ignoreCase: IGNORE_CASE,
    });

    if (items.length > 0) {
        return { ok: true, items };
    }

    /**
     * If the result is empty because every match was filtered out by an
     * ignore file or was a skipped symlink, suppress the "not found target
     * file" error. The fallback walk drops the file-based cascade (`ignoreFileNames: []`) and
     * SKIP_DIRECTORY_NAMES, so a path in `.git/` or `node_modules/` that exists is not "not found".
     */
    const itemsWithoutIgnore = await walk({
        cwd: options.cwd,
        patterns,
        ignoreFileNames: [],
        ignoreRules: [DEFAULT_IGNORE_PATTERNS],
        // No skipDirectoryNames: this walk runs only when nothing was selected, so entering those directories costs nothing otherwise
        noGlob: options.noGlob,
        // A secret is often in a dotfile such as `.env`, so `**/*` selects dotfiles too
        dot: true,
        followSymlinks: false,
        ignoreCase: IGNORE_CASE,
        // Count skipped symlinks as matches without reading their targets,
        // so a pattern that matches only symlinks is not "not found".
        listSymlinks: true,
    });
    return {
        ok: itemsWithoutIgnore.length > 0,
        items: [] as string[],
    };
};
