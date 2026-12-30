import { lstatSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { walk, walkIterateSync, type WalkOptions } from "@secretlint/walker";
import debug0 from "debug";

const debug = debug0("secretlint");

/**
 * Directories that are never searched, at any depth, also outside `cwd` and in a path given directly.
 * They are names and not rules from `cwd`, so `../shared/node_modules` is skipped too.
 */
const SKIP_DIRECTORY_NAMES = [".git", "node_modules"];
/**
 * The config files and the ignore files of secretlint, which are never linted, in any directory.
 * They are whole names: a name is looked up, not matched as a pattern.
 */
const SKIP_FILE_NAMES = [
    ".secretlintrc",
    ".secretlintrc.json",
    ".secretlintrc.yaml",
    ".secretlintrc.yml",
    ".secretlintrc.js",
    ".secretlintrc.cjs",
    ".secretlintrc.ts",
    ".secretlintignore",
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
 * Whether `pattern` is an existing path from `cwd` that has a directory of SKIP_DIRECTORY_NAMES on its way.
 * As in the walker, `\` is a separator, `..` and the directories from `cwd` up are not names that are checked,
 * and a path below a symbolic link is not found (a link named by the path itself is found).
 */
const isExistingPathInSkippedDirectory = (pattern: string, cwd: string): boolean => {
    const base = path.resolve(cwd);
    const absPath = path.resolve(base, pattern.replaceAll("\\", "/"));
    const fromCwd = path.relative(base, absPath);
    if (fromCwd === "") return false;
    const names = fromCwd.split(path.sep);
    if (!names.some((name) => SKIP_DIRECTORY_NAMES.includes(name.toLowerCase()))) return false;
    const isOutside = names[0] === ".." || path.isAbsolute(fromCwd);
    // A link between `cwd` and the path is not followed, so nothing below it is found
    if (!isOutside) {
        let current = base;
        for (const name of names.slice(0, -1)) {
            current = path.join(current, name);
            try {
                if (lstatSync(current).isSymbolicLink()) return false;
            } catch {
                return false;
            }
        }
    }
    try {
        lstatSync(absPath);
        return true;
    } catch {
        return false;
    }
};

// The characters that make an argument a glob pattern for the walker, and `!` that makes it an exclusion
const GLOB_CHARACTERS = /[*?[\]{}]|[@+!]\(|^!/;

/**
 * The arguments that are read as glob patterns because of their characters, and that are also the paths of
 * existing files or directories. When no file is found, the error names them, because the user probably
 * meant the paths: `app/[id]/page.tsx` is a glob pattern that does not match the file of that name.
 */
export const findPathsReadAsGlobs = (patterns: readonly string[], cwd: string): string[] => {
    return patterns.filter((pattern) => {
        if (!GLOB_CHARACTERS.test(pattern.replaceAll("\\", "/"))) return false;
        try {
            lstatSync(path.resolve(cwd, pattern));
            return true;
        } catch {
            return false;
        }
    });
};

/**
 * Search files matching the given patterns under `options.cwd`.
 * Always skips SKIP_DIRECTORY_NAMES and SKIP_FILE_NAMES. When `respectGitignore` is true
 * (default), nested `.gitignore` files are respected with Git semantics.
 *
 * Symlinks encountered while walking are not followed, like Prettier,
 * gitleaks, and ripgrep. A symlink passed explicitly as a pattern is
 * still resolved and scanned.
 *
 * A pattern with a glob character (`*`, `?`, `[`, `]`, `{`, `}`, or `(` after `@`, `+`, `!`) is a glob pattern,
 * also when a file of that name exists: only the text of a pattern decides.
 * To pass the path of a file whose name has such a character, set `noGlob: true` (CLI: `--no-glob`).
 *
 * `items` finds the files while it is iterated, so the caller can start to use them during the search.
 * It can be iterated once. An error of the search after the first file is thrown from the iteration.
 */
export const searchFilesIterable = async (
    patterns: string[],
    options: SearchFilesOptions,
): Promise<{ ok: boolean; items: Iterable<string> }> => {
    // Each kind of ignore file decides by itself, and a path is ignored if any kind ignores it:
    // `!` in `.gitignore` does not include again what `.secretlintignore` or the given file ignores.
    const ignoreFileNames: string[] = [DEFAULT_IGNORE_FILE_NAME];
    if (options.respectGitignore !== false) ignoreFileNames.push(".gitignore");
    // The rules of the given file are matched from `cwd`
    const ignoreRules: string[][] = [];
    if (options.ignoreFilePath) ignoreRules.push(await readIgnoreFileRules(options.ignoreFilePath, options.cwd));

    debug("search patterns: %o", patterns);
    debug("search ignoreFileNames: %o", ignoreFileNames);
    debug("search ignoreRules: %o", ignoreRules);

    const walkOptions: WalkOptions = {
        cwd: options.cwd,
        patterns,
        ignoreFileNames,
        ignoreRules,
        skipDirectoryNames: SKIP_DIRECTORY_NAMES,
        skipFileNames: SKIP_FILE_NAMES,
        noGlob: options.noGlob,
        // A secret is often in a dotfile such as `.env`, so `**/*` selects dotfiles too
        dot: true,
        followSymlinks: false,
        ignoreCase: IGNORE_CASE,
    };
    // Find the first file here, because an empty result needs another search
    const items = walkIterateSync(walkOptions);
    const first = items.next();
    if (!first.done) {
        const firstItem = first.value;
        return {
            ok: true,
            items: (function* () {
                yield firstItem;
                yield* items;
            })(),
        };
    }

    /**
     * If the result is empty because every match was filtered out by an
     * ignore file or was a skipped symlink, suppress the "not found target
     * file" error. The fallback walk drops the ignore files and the given ignore file.
     * It keeps SKIP_DIRECTORY_NAMES, so it does not read `.git/` or `node_modules/`, and SKIP_FILE_NAMES:
     * a pattern that selects only config files is "not found".
     * A path in `.git/` or `node_modules/` that is given directly and exists is not "not found" either.
     */
    if (patterns.some((pattern) => isExistingPathInSkippedDirectory(pattern, options.cwd))) {
        return { ok: true, items: [] };
    }
    const itemsWithoutIgnore = await walk({
        cwd: options.cwd,
        patterns,
        ignoreFileNames: [],
        skipDirectoryNames: SKIP_DIRECTORY_NAMES,
        skipFileNames: SKIP_FILE_NAMES,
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
        items: [],
    };
};

/**
 * The same as {@link searchFilesIterable}, but find all files first
 */
export const searchFiles = async (
    patterns: string[],
    options: SearchFilesOptions,
): Promise<{ ok: boolean; items: string[] }> => {
    const { ok, items } = await searchFilesIterable(patterns, options);
    return { ok, items: [...items] };
};
