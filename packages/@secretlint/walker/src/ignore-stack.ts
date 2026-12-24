import { lstatSync, readFileSync } from "node:fs";
import path from "./path.js";
import { decodeBytes, toFileSystemPath } from "./file-name.js";
import { compileGitignore, foldName, type DirectoryRules, type Gitignore } from "./gitignore.js";
import { relativeFrom } from "./relative.js";

/**
 * One level of the cascade ignore stack. Each level holds the rules from a
 * single `.gitignore` file (or the root extra-patterns), the absolute
 * directory those rules are anchored to, and a link to its parent level.
 *
 * Modeled after ripgrep's `ignore` crate
 * (https://docs.rs/ignore/latest/ignore/gitignore/), where each
 * `Gitignore` matcher records its own root and the parent chain is walked
 * at match time. We avoid `.gitignore` content rewriting that way: rules
 * stay verbatim, and the path-side is made relative to each matcher's
 * root before being tested.
 */
export type IgnoreChain = {
    /** Absolute directory the matcher is rooted at (native separators). */
    dir: string;
    /**
     * The matcher that has only the rules of this level.
     * It tests only the path, without its parent directories. See {@link isIgnoredByChain}.
     */
    matcher: Gitignore;
    /** Match case-insensitively. It is the same for all levels of a chain. */
    ignoreCase: boolean;
    /**
     * The source of the rules of this level: the built-in patterns (0), a set of extra rules,
     * or the files of one name in `ignoreFileNames`.
     * The levels of each source decide by themselves, like the ignore files of Git:
     * a deeper level is stronger, and `!` includes again only what the same source ignores.
     * A path is ignored if any source ignores it.
     */
    source: number;
    /** The number of levels above this level. A level that was added later is deeper. */
    depth: number;
    /** Parent level, or null at the root. */
    parent: IgnoreChain | null;
};

/**
 * The source of the files of the name `ignoreFileNames[index]`.
 * Negative, so it never equals the source of the built-in patterns (0) or of a set of extra rules (1, 2, ...).
 */
const sourceOfIgnoreFile = (index: number): number => -1 - index;

/**
 * Sort the levels by source, and leaf → root within a source,
 * so that the levels of a source are next to each other.
 */
const groupBySource = <T extends { level: IgnoreChain }>(items: T[]): T[] => {
    return items.length > 1
        ? items.sort((a, b) => a.level.source - b.level.source || b.level.depth - a.level.depth)
        : items;
};

/**
 * Decide from the results of the levels, grouped by source and leaf → root within a source.
 * Within a source, the first level that has a matching rule decides.
 * A path is ignored if any source ignores it.
 */
const isIgnoredBySources = <T extends { level: IgnoreChain }>(
    items: readonly T[],
    test: (item: T) => { ignored: boolean; unignored: boolean },
): boolean => {
    let decidedSource: number | null = null;
    for (let index = 0; index < items.length; index++) {
        const item = items[index] as T;
        // This source already included the path again
        if (item.level.source === decidedSource) continue;
        const r = test(item);
        if (r.ignored) return true;
        if (r.unignored) decidedSource = item.level.source;
    }
    return false;
};

/**
 * Create the matcher of a level for the content of ignore files.
 */
const createMatcher = (
    contents: readonly string[],
    ignoreCase: boolean,
): Pick<IgnoreChain, "matcher" | "ignoreCase"> => {
    return { matcher: compileGitignore(contents, { ignoreCase }), ignoreCase };
};

/**
 * Build the root level of the cascade for a walk rooted at `cwd`.
 * `extraPatterns` are evaluated at the root, so they behave as if the
 * caller dropped a synthetic `.gitignore` at `cwd`.
 * Each of `extraSources` is also anchored at `cwd`, and it is a source of its own (see {@link IgnoreChain.source}).
 */
export const createRootIgnore = (
    cwd: string,
    extraPatterns: readonly string[],
    ignoreCase: boolean = false,
    extraSources: readonly (readonly string[])[] = [],
): IgnoreChain => {
    let chain: IgnoreChain = {
        dir: cwd,
        ...createMatcher(extraPatterns, ignoreCase),
        source: 0,
        depth: 0,
        parent: null,
    };
    for (let index = 0; index < extraSources.length; index++) {
        chain = {
            dir: cwd,
            ...createMatcher(extraSources[index] as readonly string[], ignoreCase),
            source: index + 1,
            depth: chain.depth + 1,
            parent: chain,
        };
    }
    return chain;
};

/**
 * Read an ignore file and return its content, or null when the file is
 * absent or unreadable. ENOENT / EACCES are tolerated so a single missing
 * or locked ignore file does not abort the entire walk; other errors are
 * wrapped and rethrown with the original error preserved on `cause`.
 */
/**
 * Whether `filePath` is a regular file and not a symbolic link.
 * An ignore file that is a link is not read, as in Git (2.32 and later) and as the walk does with `presentNames`,
 * so a file gives the same result when it is found by a walk and when its path is given.
 */
const isRegularFile = (filePath: string): boolean => {
    try {
        return lstatSync(toFileSystemPath(filePath), { throwIfNoEntry: false })?.isFile() === true;
    } catch {
        return false;
    }
};

const tryReadIgnoreFile = (filePath: string): string | null => {
    try {
        // A rule can have a name that is not valid UTF-8, as the names of the entries
        return decodeBytes(readFileSync(toFileSystemPath(filePath)));
    } catch (error) {
        const code = (error as NodeJS.ErrnoException).code;
        if (code === "ENOENT" || code === "EACCES") return null;
        throw new Error(`Failed to read ignore file: ${filePath}`, { cause: error });
    }
};

/**
 * Extend the chain with a level for each ignore file of `dir`. If `dir` has no ignore file
 * (or all candidate files are empty), returns `parent` unchanged so callers
 * can avoid pushing no-op levels.
 * Each file is a level of its own, and the files of one name are one source (see {@link IgnoreChain.source}).
 *
 * `presentNames` is an optional pre-filter (e.g. derived from `Dirent[]`)
 * of the ignore-file names that actually exist in `dir`; when provided we
 * skip the readFile ENOENT round-trip for missing files entirely.
 */
export const extendIgnore = (
    parent: IgnoreChain,
    dir: string,
    ignoreFiles: readonly string[],
    presentNames?: ReadonlySet<string>,
): IgnoreChain => {
    let chain = parent;
    for (let index = 0; index < ignoreFiles.length; index++) {
        const name = ignoreFiles[index] as string;
        if (presentNames ? !presentNames.has(name) : !isRegularFile(path.join(dir, name))) continue;
        const content = tryReadIgnoreFile(path.join(dir, name));
        if (content === null || content.trim().length === 0) continue;
        chain = {
            dir,
            ...createMatcher([content], parent.ignoreCase),
            source: sourceOfIgnoreFile(index),
            depth: chain.depth + 1,
            parent: chain,
        };
    }
    return chain;
};

/**
 * Return the path of `fullPath` relative to the level's directory in POSIX form,
 * or null when the path is not inside the directory.
 */
const relativeInLevel = (level: IgnoreChain, fullPath: string): string | null => relativeInDir(level.dir, fullPath);

/** `dir` and `other` are the same directory. They can use different separators on Windows. */
const isSameDirectory = (dir: string, other: string): boolean => dir === other || relativeFrom(dir, other) === "";

/** `fullPath` is below the directory `dir` */
const isBelow = (dir: string, fullPath: string): boolean => relativeInDir(dir, fullPath) !== null;

/**
 * Return the path of `fullPath` relative to the directory `dir` in POSIX form,
 * or null when the path is not inside the directory.
 */
const relativeInDir = (dir: string, fullPath: string): string | null => {
    const rel = relativeFrom(dir, fullPath);
    // Skip levels whose dir does not contain fullPath. The path leaves
    // the level only when the relative result IS the literal `..`
    // directive or starts with `..` followed by a separator, never
    // when it merely starts with two dots in a directory name like
    // `..config/file`.
    if (rel === "" || rel === ".." || rel.startsWith(`..${path.sep}`) || path.isAbsolute(rel)) return null;
    return path.sep === "\\" ? rel.replaceAll("\\", "/") : rel;
};

/**
 * The ignore state of a directory that the walker reads.
 * The entries of the directory are tested by {@link isIgnoredInDir}.
 */
export type DirIgnoreState = {
    /**
     * true if the directory or one of its parent directories is ignored, so all the entries are ignored.
     * It can be true only for the directory where a walk starts: the walker does not read an ignored directory.
     */
    ignored: boolean;
    /** Match case-insensitively */
    ignoreCase: boolean;
    /** The levels of the chain that contain the directory, grouped by source, leaf → root within a source */
    levels: {
        level: IgnoreChain;
        /** The rules of the level for the entries of the directory */
        directoryRules: DirectoryRules;
    }[];
    /**
     * The levels of the chain whose directory is below the directory, such as the levels at `cwd` when a walk starts
     * above `cwd`. A level is added to `levels` in the directory of the level.
     */
    pendingLevels: readonly IgnoreChain[];
};

/**
 * Create the ignore state of `absDir` whose entries are tested with `chain`.
 *
 * Git does not look into an ignored directory, so a path is ignored if one of its parent directories is.
 * The walker does not read an ignored directory, so only the directory where a walk starts (`parent` is null)
 * is tested with its parent directories. For the other directories, each entry is tested alone.
 */
export const createDirIgnoreState = (
    chain: IgnoreChain,
    absDir: string,
    parent: DirIgnoreState | null,
): DirIgnoreState => {
    const levels: DirIgnoreState["levels"] = [];
    const pendingLevels: IgnoreChain[] = [];
    for (let cur: IgnoreChain | null = chain; cur !== null; cur = cur.parent) {
        let relDir: string;
        if (isSameDirectory(cur.dir, absDir)) {
            relDir = "";
        } else {
            const rel = relativeInLevel(cur, absDir);
            // The entries of the directory are not in this level
            if (rel === null) {
                // The level is for a directory below this directory
                if (isBelow(absDir, cur.dir)) pendingLevels.push(cur);
                continue;
            }
            relDir = `${rel}/`;
        }
        levels.push({ level: cur, directoryRules: cur.matcher.forDirectory(relDir) });
    }
    return {
        ignored: parent === null && isIgnoredByChain(chain, absDir, true),
        ignoreCase: chain.ignoreCase,
        levels: groupBySource(levels),
        pendingLevels,
    };
};

const NO_LEVELS: readonly IgnoreChain[] = [];

/**
 * Create the ignore state of the directory `name` in the directory of `parent`, which the walker reads
 * because `parent` does not ignore it. `chain` is `parentChain` extended with the ignore files of the directory.
 * The rules of each level of the parent are picked with the name only (`forSubdirectory`).
 * {@link createDirIgnoreState} gives the same state: it picks the rules by reading the names of the path one by one.
 */

export const createSubdirIgnoreState = (
    chain: IgnoreChain,
    parentChain: IgnoreChain,
    parent: DirIgnoreState,
    absDir: string,
    name: string,
): DirIgnoreState => {
    const levels: DirIgnoreState["levels"] = [];
    // The levels that start in this directory: the ignore files of the directory,
    // and the levels of the chain for this directory, such as the levels at `cwd` when a walk starts above `cwd`
    for (let cur: IgnoreChain = chain; cur !== parentChain; cur = cur.parent as IgnoreChain) {
        levels.push({ level: cur, directoryRules: cur.matcher.forDirectory("") });
    }
    let pendingLevels: IgnoreChain[] | undefined;
    for (const level of parent.pendingLevels) {
        if (isSameDirectory(level.dir, absDir)) {
            levels.push({ level, directoryRules: level.matcher.forDirectory("") });
        } else if (isBelow(absDir, level.dir)) {
            (pendingLevels ??= []).push(level);
        }
    }
    const startCount = levels.length;
    const parentLevels = parent.levels;
    for (let index = 0; index < parentLevels.length; index++) {
        const { level, directoryRules } = parentLevels[index] as DirIgnoreState["levels"][number];
        levels.push({ level, directoryRules: level.matcher.forSubdirectory(directoryRules, name) });
    }
    return {
        ignored: false,
        ignoreCase: parent.ignoreCase,
        // The levels of the parent are grouped by source already
        levels: startCount > 0 ? groupBySource(levels) : levels,
        pendingLevels: pendingLevels ?? NO_LEVELS,
    };
};

/**
 * Same as {@link isIgnoredByChain} for the entry `name` of the directory of `state`.
 */
export const isIgnoredInDir = (state: DirIgnoreState, name: string, isDirectory: boolean): boolean => {
    if (state.ignored) return true;
    const levels = state.levels;
    // The matchers find the rules by the name of the entry, so the path is not created.
    // All levels use the same name.
    if (levels.length === 0) return false;
    const foldedName = foldName(name, state.ignoreCase);
    // Same as isIgnoredBySources, without a function for each entry
    let decidedSource: number | null = null;
    for (let index = 0; index < levels.length; index++) {
        const { level, directoryRules } = levels[index] as DirIgnoreState["levels"][number];
        // This source already included the path again
        if (level.source === decidedSource) continue;
        const r = level.matcher.testEntry(directoryRules, foldedName, isDirectory);
        if (r.ignored) return true;
        if (r.unignored) decidedSource = level.source;
    }
    return false;
};

/**
 * Ask each level whether it has a rule for the path itself (see {@link isIgnoredBySources}).
 * Within a source, the rules of a deeper ignore file are stronger,
 * and the last matching rule of a file decides, so the first level that has a matching rule decides.
 * Each level tests the path relative to its own `dir`:
 * a rule in `packages/foo/.gitignore` is anchored at `packages/foo/`.
 */
const isPathIgnoredByChain = (chain: IgnoreChain, fullPath: string, isDirectory: boolean): boolean => {
    const levels: { level: IgnoreChain; relPosix: string }[] = [];
    for (let cur: IgnoreChain | null = chain; cur !== null; cur = cur.parent) {
        const relPosix = relativeInLevel(cur, fullPath);
        if (relPosix === null) continue;
        levels.push({ level: cur, relPosix });
    }
    return isIgnoredBySources(groupBySource(levels), ({ level, relPosix }) =>
        level.matcher.test(isDirectory ? `${relPosix}/` : relPosix),
    );
};

/**
 * Return true if the path is ignored, like Git:
 * a path is ignored if one of its parent directories is ignored, or if the path itself is.
 * A parent directory is tested from the directory of the root level.
 *
 * `fullPath` is the absolute path to test (native separators OK).
 * `isDirectory` tells if the path is a directory (`foo/` matches only a directory).
 */
export const isIgnoredByChain = (chain: IgnoreChain, fullPath: string, isDirectory: boolean): boolean => {
    let root = chain;
    while (root.parent !== null) root = root.parent;
    const relPosix = relativeInLevel(root, fullPath);
    if (relPosix !== null) {
        for (let index = relPosix.indexOf("/"); index !== -1; index = relPosix.indexOf("/", index + 1)) {
            const parentDir = path.join(root.dir, relPosix.slice(0, index));
            if (isPathIgnoredByChain(chain, parentDir, true)) return true;
        }
    }
    return isPathIgnoredByChain(chain, fullPath, isDirectory);
};
