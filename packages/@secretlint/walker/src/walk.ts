import { lstatSync, readdirSync, realpathSync, statSync, type Dirent } from "node:fs";
import path from "./path.js";
import {
    createDirIgnoreState,
    createRootIgnore,
    createSubdirIgnoreState,
    extendIgnore,
    isIgnoredByChain,
    isIgnoredInDir,
    type DirIgnoreState,
    type IgnoreChain,
} from "./ignore-stack.js";
import { decodeBytes, toFileSystemPath } from "./file-name.js";
import { foldName } from "./gitignore.js";
import { isDynamicPattern, simplifyBelowRoot, splitGlobRoot } from "./glob-root.js";
import { compileGlobStepper, expandBraces, GlobPatternError, type GlobStepper } from "./glob-pattern.js";
import {
    combineFileMatchers,
    globFileMatcher,
    globFileMatcherFromAbove,
    MATCH_ALL,
    type FileMatcher,
} from "./file-matcher.js";
import { relativeFrom } from "./relative.js";

/** Public options for {@link walk}. */
export type WalkOptions = {
    /** Starting directory. All relative paths in `patterns` resolve here. */
    cwd: string;
    /** Glob patterns and/or static paths. Omit to walk all of `cwd`. */
    patterns?: string[];
    /**
     * Names of ignore files that are looked up in each directory (e.g. `[".secretlintignore", ".gitignore"]`).
     * The rules of a file are matched from its directory and apply to its directory and below:
     * `/dist` in `src/.gitignore` is `src/dist`.
     * The files of each name decide by themselves, like `.gitignore` of Git: the file in a deeper
     * directory is stronger, and `!` includes again only what the files of the same name ignore.
     * A path is ignored if the files of any name, or a set of `ignoreRules`, ignore it.
     */
    ignoreFileNames?: string[];
    /**
     * Sets of ignore rules that are given directly (e.g. `[["*.log"], linesOfAFileThatTheUserGave]`).
     * The rules are matched from `cwd`, as if they were in an ignore file in `cwd`:
     * `/dist` is `<cwd>/dist`, and `*.log` matches in `cwd` and below.
     * They do not reach a path outside `cwd`: use `skipDirectoryNames` / `skipFileNames`
     * for names such as `node_modules` that are skipped everywhere.
     * A rule is a line of an ignore file. Each set decides by itself:
     * `!` includes again only what the same set ignores.
     */
    ignoreRules?: string[][];
    /**
     * Names of directories that are never searched, at any depth (e.g. `[".git", "node_modules"]`).
     * Unlike `ignoreRules`, which are matched from `cwd`, a name is checked wherever the directory is:
     * below `cwd`, outside `cwd` (`../shared/node_modules`), and in a path given in `patterns`
     * (`node_modules/a.js` selects nothing). The directories from `cwd` up are not checked.
     * A name is a whole name, not a pattern. The names follow `ignoreCase`.
     */
    skipDirectoryNames?: string[];
    /**
     * Names of files that are never selected, in any directory (e.g. `[".secretlintrc.json"]`).
     * Like `skipDirectoryNames`, a name is checked wherever the file is, also outside `cwd`
     * and in a path given in `patterns`.
     * A name is a whole name, not a pattern. The names follow `ignoreCase`.
     */
    skipFileNames?: string[];
    /**
     * Match the ignore rules case-insensitively, like `core.ignoreCase` of Git.
     * Git sets it to true for a repository on a case-insensitive file system.
     * Only A-Z are folded. Default: false
     */
    ignoreCase?: boolean;
    /**
     * Whether `*`, `?`, `[...]` and `**` in `patterns` match a name that starts with `.`,
     * such as `.env` and `.github/`. A pattern that names the dot itself, such as `.*` or
     * `**\/.env`, matches it with any value.
     * false is what `path.matchesGlob()` of Node.js does. Default: false
     */
    dot?: boolean;
    /**
     * Treat every entry in `patterns` as a literal path, even when it
     * contains glob special characters such as `[`, `(`, `{`, `?`.
     */
    noGlob?: boolean;
    /**
     * When true (default) the walker follows directory symlinks during
     * search but still treats them as their symlink path for ignore
     * matching (so cascaded `.gitignore` rules apply at the symlink's
     * location, not the resolved target). Cycles are detected via
     * realpath and skipped.
     */
    followSymlinks?: boolean;
    /**
     * Only used when `followSymlinks` is false. When true, a symlink entry
     * is returned by its own path, like a regular file, without resolving
     * or reading its target. Useful for asking "did the patterns match
     * anything, including symlinks we skip?". Default: false.
     */
    listSymlinks?: boolean;
};

const toPosix = (p: string): string => (path.sep === "\\" ? p.replaceAll("\\", "/") : p);

// Patterns that match every file path when `dot` is true, so the matcher can be skipped.
const MATCH_ALL_PATTERNS = new Set(["**", "**/*"]);

/**
 * Run `action` for a part of the entry `source` of `patterns`.
 * An error for the part is thrown again for the whole entry, so the caller of the walker can find the entry.
 */
const forSource = <T>(source: string, action: () => T): T => {
    try {
        return action();
    } catch (error) {
        if (error instanceof GlobPatternError && error.pattern !== source) {
            throw new GlobPatternError(error.code, error.reason, source);
        }
        throw error;
    }
};

/**
 * Compile the glob patterns of a group: a file is selected when any of the patterns matches.
 * Returns null when every file is selected.
 *
 * The patterns are matched by `glob-pattern.ts`, not by the matcher of the ignore rules (`gitignore-pattern.ts`):
 * include patterns have the syntax of `path.matchesGlob()` of Node.js, such as brace expansion (`**\/*.{ts,js}`).
 * Ignore rules have the syntax of `.gitignore`, which has no braces, and the two are not unified.
 */
const compilePatterns = (
    patterns: readonly string[],
    sources: ReadonlyMap<string, string>,
    dot: boolean,
): GlobStepper[] | null => {
    // The patterns are compiled also when they are not needed, so a pattern over a limit is always an error
    const steppers = patterns.map((pattern) =>
        forSource(sources.get(pattern) ?? pattern, () => compileGlobStepper(pattern, { dot })),
    );
    if (patterns.length === 0) return null;
    if (dot && patterns.every((pattern) => MATCH_ALL_PATTERNS.has(pattern))) return null;
    return steppers;
};

/**
 * The matcher of a walk from `rootDir`: the files that one of `patterns` (null: every file) matches,
 * without the files that a pattern of `exclusions` matches.
 * An exclusion is matched with the path from `cwd`, so it applies to all the directories that are walked.
 */
const createFileMatcher = (
    patterns: readonly GlobStepper[] | null,
    exclusions: readonly GlobStepper[],
    cwd: string,
    rootDir: string,
): FileMatcher => {
    const include = patterns === null ? [MATCH_ALL] : patterns.map((pattern) => globFileMatcher(pattern));
    if (exclusions.length === 0) return combineFileMatchers(include, []);
    // A walk that starts above `cwd`, such as from `../*/**` or `/[h]ome/**`, comes into `cwd` on its way
    const down = path.relative(rootDir, cwd);
    if (down !== "" && !isOutside(down)) {
        const names = toPosix(down).split("/");
        return combineFileMatchers(
            include,
            exclusions.map((exclusion) => globFileMatcherFromAbove(exclusion, names)),
        );
    }
    const fromCwd = toPosix(path.relative(cwd, rootDir));
    const prefix = fromCwd === "" ? "" : `${fromCwd}/`;
    return combineFileMatchers(
        include,
        exclusions.map((exclusion) => globFileMatcher(exclusion, prefix)),
    );
};

/**
 * Patterns sharing the same static-prefix root, grouped together so the
 * walker descends into each root once.
 */
type PatternGroup = {
    rootDir: string;
    matchPatterns: string[];
    /** For each of `matchPatterns`: the entry of `patterns` that it is a part of */
    sources: Map<string, string>;
};

/** A `..` segment, also as a member of braces (`{..,a}`), but not the `..` of a range (`{1..3}`) */
const DOT_DOT_SEGMENT = /(?:^|[/{,])\.\.(?:[/},]|$)/;

/**
 * Group user-supplied patterns by the static prefix they descend from.
 *
 * Each group represents one directory the walker descends into; patterns
 * that share a static prefix collapse into the same group so the walker
 * traverses each directory at most once.
 *
 * Each pattern is read in this order:
 *
 * 1. With `noGlob`, it is a path.
 * 2. A pattern that is the path of an existing file or directory is that path, even when its name has
 *    glob characters (e.g. `input-[group].md`) or starts with `!`, so users don't need `--no-glob` for it.
 * 3. A pattern that starts with `!` is an exclusion: the rest of it is a glob pattern from `cwd`,
 *    and the files that it matches are left out. This is decided for the whole pattern, before it is split,
 *    so the `!` of `src/!(a).ts` is not an exclusion.
 * 4. A pattern without glob characters is a path. As a glob pattern it would match only itself.
 * 5. Any other pattern is a glob pattern.
 *
 * A path is flagged with the empty-string sentinel so the caller knows to
 * take the literal-path branch via {@link handleStaticPath}.
 * For a glob pattern, {@link splitGlobRoot} pulls the static prefix off the front
 * of the pattern and the remainder is stored as the per-group match pattern.
 * Braces are expanded before that when the patterns that they expand to start in different directories,
 * so `{src,test}/**` walks only `src` and `test`.
 *
 * - When `patterns` is omitted, or all of them are exclusions, returns a single group rooted at `cwd`.
 */
const groupPatterns = (
    cwd: string,
    patterns: readonly string[] | undefined,
    noGlob: boolean | undefined,
): { groups: PatternGroup[]; exclusions: { pattern: string; source: string }[] } => {
    if (patterns === undefined || patterns.length === 0) {
        return { groups: [{ rootDir: cwd, matchPatterns: [], sources: new Map() }], exclusions: [] };
    }
    const exists = (pattern: string): boolean => {
        try {
            statSync(toFileSystemPath(path.resolve(cwd, pattern)));
            return true;
        } catch {
            return false;
        }
    };
    const byRoot = new Map<string, PatternGroup>();
    const upsert = (rootDir: string, pattern: string, source: string): void => {
        const absoluteRoot = rootDir === "" ? toPosix(cwd) : toPosix(path.resolve(cwd, rootDir));
        let group = byRoot.get(absoluteRoot);
        if (!group) {
            group = { rootDir: absoluteRoot, matchPatterns: [], sources: new Map() };
            byRoot.set(absoluteRoot, group);
        }
        if (!group.matchPatterns.includes(pattern)) {
            group.matchPatterns.push(pattern);
            group.sources.set(pattern, source);
        }
    };
    const exclusions: { pattern: string; source: string }[] = [];
    let hasInclusion = false;
    for (const raw of patterns) {
        const normalized = raw.replaceAll("\\", "/");
        // Before the glob characters and `!` are read: the name of an existing file can have them
        if (normalized.includes("\uFFFD") && !exists(normalized)) {
            const found = findPathsOfReplacedName(path.resolve(cwd, normalized));
            for (const foundPath of found) upsert(foundPath, "", raw);
            if (found.length > 0) continue;
        }
        const isExclusion = normalized.startsWith("!");
        const isDynamic = isDynamicPattern(normalized);
        if (noGlob || ((isDynamic || isExclusion) && exists(normalized)) || (!isDynamic && !isExclusion)) {
            upsert(normalized, "", raw);
            continue;
        }
        if (isExclusion) {
            exclusions.push({ pattern: normalized.slice(1), source: raw });
            continue;
        }
        hasInclusion = true;
        const whole = splitGlobRoot(normalized);
        // `..` is removed with the segment before it before a pattern matches, as in Node.js,
        // so the directory to walk is read from the simpler pattern: `docs/*/../**/*.md` walks `docs` with `**/*.md`
        const expanded = forSource(raw, () => expandBraces(normalized)).map((pattern) => ({
            ...splitGlobRoot(simplifyBelowRoot(pattern)),
            source: pattern,
        }));
        if (!DOT_DOT_SEGMENT.test(normalized) && expanded.every((item) => item.rootDir === whole.rootDir)) {
            // One pattern is one matcher, which is faster than a matcher for each of the expanded patterns
            upsert(whole.rootDir, whole.matchPattern, raw);
        } else {
            const isAbsolute = normalized.startsWith("/");
            for (const item of expanded) {
                // As for Node.js, a pattern that ends with `/` matches no file,
                // and a pattern that starts with `/` only because a member of the braces is empty
                // (`{src,}/a`) matches no path from `cwd`
                if (item.matchPattern === "") continue;
                if (!isAbsolute && item.rootDir === "/" && /^\/[^/]/.test(item.source)) continue;
                upsert(item.rootDir, item.matchPattern, raw);
            }
        }
    }
    // Only exclusions select all other files. Patterns that can match nothing select nothing.
    if (byRoot.size === 0 && !hasInclusion) {
        return { groups: [{ rootDir: cwd, matchPatterns: [], sources: new Map() }], exclusions };
    }
    return { groups: [...byRoot.values()], exclusions };
};

const isDirectory = (absPath: string): boolean => {
    try {
        return statSync(toFileSystemPath(absPath)).isDirectory();
    } catch {
        return false;
    }
};

const isSymlink = (absPath: string): boolean => {
    try {
        return lstatSync(toFileSystemPath(absPath)).isSymbolicLink();
    } catch {
        return false;
    }
};

/**
 * Where a path named in the patterns goes through a symbolic link.
 * "self": the path itself is a link. "ancestor": a directory between `cwd` and the path is a link.
 * The directories from `cwd` up to the root are not looked at: `cwd` is the place the user chose.
 * A path outside `cwd` is looked at only itself.
 */
const symlinkOnPath = (cwd: string, absPath: string): "self" | "ancestor" | null => {
    const fromCwd = path.relative(cwd, absPath);
    if (fromCwd === "") return null;
    if (isOutside(fromCwd)) {
        return isSymlink(absPath) ? "self" : null;
    }
    const names = fromCwd.split(path.sep);
    let current = cwd;
    for (let i = 0; i < names.length; i++) {
        current = path.join(current, names[i]);
        if (isSymlink(current)) return i === names.length - 1 ? "self" : "ancestor";
    }
    return null;
};

/** Whether a result of `path.relative()` goes out of its base. A name such as `..cache` does not. */
const isOutside = (relative: string): boolean => {
    return relative === ".." || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative);
};

/** What the walker uses of a `Dirent` */
type DirectoryEntry = Pick<Dirent, "name" | "isFile" | "isDirectory" | "isSymbolicLink">;

/**
 * Read the entries of a directory. A byte of a name that is not valid UTF-8 is kept in the name (see `file-name.ts`).
 */
const readEntries = (absDir: string): DirectoryEntry[] => {
    const directory = toFileSystemPath(absDir);
    let entries: DirectoryEntry[] = [];
    try {
        // On a file system that does not give the types of the entries, Node.js can not join a Buffer and the name of an entry
        entries = typeof directory === "string" ? readdirSync(directory, { withFileTypes: true }) : [];
        // Names as strings are faster to read, and almost no directory has a name that is not valid UTF-8.
        // Node.js puts U+FFFD in such a name, so only a directory with it is read again as bytes.
        if (typeof directory === "string" && !entries.some((entry) => entry.name.includes("\uFFFD"))) return entries;
    } catch (error) {
        // On a file system that does not give the types of the entries, Node.js calls lstat with the names as strings,
        // and it fails for such a name. If the directory itself does not exist, the next read fails too.
        if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    }
    const entryByName = new Map(entries.map((entry) => [entry.name, entry]));
    const result: DirectoryEntry[] = [];
    // Bun does not return the types of the entries with `encoding: "buffer"`, so they are read with lstat
    for (const bytes of readdirSync(directory, { encoding: "buffer" })) {
        const name = decodeBytes(bytes);
        const entry = name.includes("\uFFFD") ? undefined : entryByName.get(name);
        if (entry !== undefined) {
            result.push(entry);
            continue;
        }
        const stats = lstatSync(toFileSystemPath(path.join(absDir, name)), { throwIfNoEntry: false });
        if (stats !== undefined) result.push(Object.assign(stats, { name }));
    }
    return result;
};

/**
 * Find the paths that Node.js shows as `absPath`, in which U+FFFD replaced the bytes that are not valid UTF-8.
 * An argument of a command is such a string, for example when a shell expands `*.txt`.
 * Names that differ only in these bytes are the same string, so all of them are returned.
 */
const findPathsOfReplacedName = (absPath: string): string[] => {
    const { root } = path.parse(absPath);
    let found = [root];
    for (const segment of absPath.slice(root.length).split(path.sep)) {
        found = found.flatMap((directory) => {
            if (!segment.includes("\uFFFD")) return [path.join(directory, segment)];
            let entries: DirectoryEntry[];
            try {
                entries = readEntries(directory);
            } catch {
                return [];
            }
            return entries
                .filter((entry) => toFileSystemPath(entry.name).toString() === segment)
                .map((entry) => path.join(directory, entry.name));
        });
    }
    // A file and a directory can be shown as the same name, and the rest of the path is only in the directory
    return found.filter((foundPath) => {
        try {
            lstatSync(toFileSystemPath(foundPath));
            return true;
        } catch {
            return false;
        }
    });
};

const readRealPath = (absPath: string): string => {
    try {
        return realpathSync(absPath);
    } catch {
        // realpathSync() reads the names as strings, so it does not find a path or a target that is not valid UTF-8
        return decodeBytes(realpathSync.native(toFileSystemPath(absPath), { encoding: "buffer" }));
    }
};

const safeReaddir = (absDir: string): DirectoryEntry[] | null => {
    try {
        return readEntries(absDir);
    } catch (error) {
        const code = (error as NodeJS.ErrnoException).code;
        if (code === "ENOENT" || code === "EACCES") return null;
        throw error;
    }
};

/**
 * Walk over `entries` and pick out which of `ignoreFiles` are present in the
 * directory as files. Used to drive `extendIgnore`'s `presentNames` so we
 * skip the readFile ENOENT round-trip for missing ignore files.
 */
const presentIgnoreNames = (
    entries: readonly DirectoryEntry[],
    ignoreFiles: readonly string[],
): ReadonlySet<string> => {
    if (ignoreFiles.length === 0) return new Set();
    const wanted = new Set(ignoreFiles);
    const found = new Set<string>();
    for (const entry of entries) {
        if (entry.isFile() && wanted.has(entry.name)) found.add(entry.name);
    }
    return found;
};

/**
 * Per-walk constants threaded through every recursive call. The same
 * instance is reused at every level of the recursion so the helpers can
 * stay slim instead of passing 5+ positional arguments.
 */
type WalkContext = {
    /** {@link WalkOptions.skipDirectoryNames} and {@link WalkOptions.skipFileNames} */
    skipNames: SkipNames;
    /** Names of ignore files (e.g. `.gitignore`) loaded at every directory inside `cwd`. */
    ignoreFiles: readonly string[];
    /**
     * The working directory. The ignore files of a directory outside it are not read, as for the directories above it,
     * so a glob such as `../shared/**` selects the same files as their paths do.
     */
    cwd: string;
    /** Per-group anchor for include-pattern matching. Equals the group's `rootDir`. */
    patternRoot: string;
    /** The files that the walk selects */
    matcher: FileMatcher;
    /**
     * Absolute file paths in POSIX form. A walk does not add a path twice,
     * but two groups of patterns can find the same file, so {@link walkSync} removes the duplicates.
     */
    results: string[];
    /** When true, descend into directory symlinks (with cycle detection). */
    followSymlinks: boolean;
    /** When true and not following, symlinks are returned by their own path. */
    listSymlinks: boolean;
    /**
     * Real paths of directory symlink targets we have already entered, used
     * to break `a → b → a` style cycles. Shared across the whole walk so
     * sibling symlinks pointing at the same target are also visited at most
     * once.
     */
    visitedRealPaths: Set<string>;
};

/**
 * Build an ignore chain by walking the directory chain from `cwd` down to
 * (and including) `targetDir`, pushing one chain level per directory that
 * contains an ignore file. This ensures that walks starting below `cwd`
 * (because of a glob's static prefix) still respect ancestor `.gitignore`
 * files.
 */
const seedAncestorIgnore = (options: {
    rootIg: IgnoreChain;
    cwd: string;
    targetDir: string;
    ignoreFiles: readonly string[];
}): IgnoreChain => {
    const { rootIg, cwd, targetDir, ignoreFiles } = options;
    const relative = path.relative(cwd, targetDir);
    if (relative === "" || isOutside(relative)) {
        return extendIgnore(rootIg, cwd, ignoreFiles);
    }
    let chain = extendIgnore(rootIg, cwd, ignoreFiles);
    let current = cwd;
    for (const segment of relative.split(path.sep).filter(Boolean)) {
        current = path.join(current, segment);
        chain = extendIgnore(chain, current, ignoreFiles);
    }
    return chain;
};

/** A directory that is being walked: its entries, and the index of the next entry */
type DirectoryFrame = {
    /** The directory with a trailing separator in the normalized form, so `prefix + name` is the same as `path.join(absDir, name)`. */
    prefix: string;
    entries: readonly DirectoryEntry[];
    index: number;
    chain: IgnoreChain;
    state: DirIgnoreState;
    /** The state of `WalkContext.matcher` for the directory */
    matchState: unknown;
};

/**
 * Walk a directory whose ignore stack has already been seeded for the
 * directory itself. Reads `absDir` once and processes entries.
 */
const walkSeeded = (absDir: string, chain: IgnoreChain, ctx: WalkContext): void => {
    // No file can be selected
    if (ctx.matcher.start === null) return;
    const entries = safeReaddir(absDir);
    if (entries === null) return;
    // Normalize the directory once, so `prefix + name` is the same as `path.join(absDir, name)`.
    const prefix = path.join(absDir, path.sep);
    processEntries(
        {
            prefix,
            entries,
            index: 0,
            chain,
            state: createDirIgnoreState(chain, absDir, null),
            matchState: ctx.matcher.start,
        },
        ctx,
    );
};

/**
 * Open a child directory: read it once, derive ignore-file presence, and
 * extend the ignore chain with that directory's ignore file (if any).
 * Returns null if the directory can not be read.
 */
const openSubdir = (
    absDir: string,
    parentChain: IgnoreChain,
    parentState: DirIgnoreState | null,
    ctx: WalkContext,
    /** `absDir` with a trailing separator in the normalized form. The caller passes it when `absDir` is already normalized. */
    prefix: string = path.join(absDir, path.sep),
    matchState: unknown = ctx.matcher.start,
    /** The name of `absDir` in its parent directory */
    name: string = path.basename(absDir),
): DirectoryFrame | null => {
    const entries = safeReaddir(absDir);
    if (entries === null) return null;
    const present = presentIgnoreNames(entries, ctx.ignoreFiles);
    const chain =
        present.size > 0 && !isOutside(path.relative(ctx.cwd, absDir))
            ? extendIgnore(parentChain, absDir, ctx.ignoreFiles, present)
            : parentChain;
    const state =
        parentState === null || parentState.ignored
            ? createDirIgnoreState(chain, absDir, parentState)
            : createSubdirIgnoreState(chain, parentChain, parentState, absDir, name);
    return { prefix, entries, index: 0, chain, state, matchState };
};

/**
 * Walk a child directory and the directories below it.
 */
const walkSubdir = (
    absDir: string,
    parentChain: IgnoreChain,
    parentState: DirIgnoreState | null,
    ctx: WalkContext,
): void => {
    const frame = openSubdir(absDir, parentChain, parentState, ctx);
    if (frame !== null) processEntries(frame, ctx);
};

/**
 * Resolve a Dirent's effective type. For symlinks the entry itself reports
 * `isFile() === isDirectory() === false`, so we stat the target to find
 * out what to do with it. Returns null when the symlink is dangling /
 * inaccessible / points to something we don't care about (sockets etc.).
 */
type EntryKind = { readonly kind: "file" | "dir"; readonly isSymlink: boolean };
// The results of resolveEntryKind are shared, so it does not create an object for each entry
const ENTRY_DIR: EntryKind = { kind: "dir", isSymlink: false };
const ENTRY_FILE: EntryKind = { kind: "file", isSymlink: false };
const ENTRY_SYMLINK_DIR: EntryKind = { kind: "dir", isSymlink: true };
const ENTRY_SYMLINK_FILE: EntryKind = { kind: "file", isSymlink: true };
const resolveEntryKind = (
    full: string,
    entry: DirectoryEntry,
    followSymlinks: boolean,
    listSymlinks: boolean,
): EntryKind | null => {
    if (entry.isDirectory()) return ENTRY_DIR;
    if (entry.isFile()) return ENTRY_FILE;
    if (!entry.isSymbolicLink()) return null;
    if (!followSymlinks) return listSymlinks ? ENTRY_SYMLINK_FILE : null;
    let info;
    try {
        info = statSync(toFileSystemPath(full));
    } catch (error) {
        const code = (error as NodeJS.ErrnoException).code;
        if (code === "ENOENT" || code === "EACCES") return null;
        throw error;
    }
    if (info.isDirectory()) return ENTRY_SYMLINK_DIR;
    if (info.isFile()) return ENTRY_SYMLINK_FILE;
    return null;
};

/**
 * For each entry: skip if its path is ignored by the cascade chain;
 * otherwise recurse (directory) or run it through the include matcher (file).
 *
 * Symlinks are handled by following the target for *search* (so a symlinked
 * directory's contents end up in the result list) while keeping the
 * symlink's path for *ignore matching* (so a `.gitignore` rule like
 * `vendor/` excludes a `vendor → /shared/lib` symlink without us having
 * to consult `/shared/lib`'s rules). Cycles are detected via realpath.
 */
/** The names of {@link WalkOptions.skipDirectoryNames} and {@link WalkOptions.skipFileNames}, folded by `ignoreCase` */
type SkipNames = {
    readonly directories: ReadonlySet<string>;
    readonly files: ReadonlySet<string>;
    readonly ignoreCase: boolean;
};

const createSkipNames = (options: WalkOptions): SkipNames => {
    const ignoreCase = options.ignoreCase === true;
    const fold = (names: string[] | undefined) => new Set((names ?? []).map((name) => foldName(name, ignoreCase)));
    return { directories: fold(options.skipDirectoryNames), files: fold(options.skipFileNames), ignoreCase };
};

const isSkippedDirectory = (skip: SkipNames, name: string): boolean =>
    skip.directories.size > 0 && skip.directories.has(foldName(name, skip.ignoreCase));

const isSkippedFile = (skip: SkipNames, name: string): boolean =>
    skip.files.size > 0 && skip.files.has(foldName(name, skip.ignoreCase));

/**
 * Whether a directory on the path from `cwd` to `absPath` has a name of `skip`.
 * `..` of a path outside `cwd` is not a name, and the directories from `cwd` up are not checked.
 * `includeSelf`: `absPath` is a directory, and its own name is checked too.
 */
const isBelowSkippedDirectory = (skip: SkipNames, cwd: string, absPath: string, includeSelf: boolean): boolean => {
    if (skip.directories.size === 0) return false;
    const names = path.relative(cwd, absPath).split(path.sep);
    const end = includeSelf ? names.length : names.length - 1;
    for (let index = 0; index < end; index++) {
        const name = names[index] as string;
        if (name !== "" && name !== ".." && isSkippedDirectory(skip, name)) return true;
    }
    return false;
};

const processEntries = (root: DirectoryFrame, ctx: WalkContext): void => {
    // The directories from `root` to the one that is being walked.
    // It is a list and not a recursive call, so a very deep tree does not overflow the call stack.
    const frames: DirectoryFrame[] = [root];
    while (frames.length > 0) {
        const frame = frames[frames.length - 1] as DirectoryFrame;
        if (frame.index >= frame.entries.length) {
            frames.pop();
            continue;
        }
        const entry = frame.entries[frame.index++] as DirectoryEntry;
        const full = frame.prefix + entry.name;
        const resolved = resolveEntryKind(full, entry, ctx.followSymlinks, ctx.listSymlinks);
        if (resolved === null) continue;
        const isDir = resolved.kind === "dir";
        // Ignore evaluation always uses the symlink's path, never the resolved target.
        // `cwd` and the directories above it are not checked, also when a walk from above `cwd` comes down to it
        if (
            isDir &&
            isSkippedDirectory(ctx.skipNames, entry.name) &&
            !path.join(ctx.cwd, path.sep).startsWith(full + path.sep)
        ) {
            continue;
        }
        if (!isDir && isSkippedFile(ctx.skipNames, entry.name)) continue;
        if (isIgnoredInDir(frame.state, entry.name, isDir)) continue;
        if (isDir) {
            if (resolved.isSymlink) {
                let real;
                try {
                    real = readRealPath(full);
                } catch (error) {
                    const code = (error as NodeJS.ErrnoException).code;
                    if (code === "ENOENT" || code === "EACCES") continue;
                    throw error;
                }
                if (ctx.visitedRealPaths.has(real)) continue;
                ctx.visitedRealPaths.add(real);
            }
            const matchState = ctx.matcher.enter(frame.matchState, entry.name);
            // No file below the directory can be selected
            if (matchState === null) continue;
            // `full` is normalized, because `prefix` is
            const child = openSubdir(full, frame.chain, frame.state, ctx, full + path.sep, matchState, entry.name);
            // The entries of the child directory are walked before the next entry of this directory
            if (child !== null) frames.push(child);
        } else if (
            ctx.matcher.matches(frame.matchState, entry.name, () => toPosix(relativeFrom(ctx.patternRoot, full)))
        ) {
            ctx.results.push(toPosix(full));
        }
    }
};

/**
 * Resolve a literal user-supplied path: stat once, then walk if it's a
 * directory or add directly if it's a file (after a final ignore check).
 */
const handleStaticPath = (options: {
    absPath: string;
    parentChain: IgnoreChain;
    ignoreFiles: readonly string[];
    results: string[];
    followSymlinks: boolean;
    listSymlinks: boolean;
    visitedRealPaths: Set<string>;
    /** The matcher for a directory, from the directory */
    matcher: FileMatcher;
    /** Whether the file `absPath` is left out by an exclusion */
    isExcluded: boolean;
    /** See {@link WalkContext.cwd} */
    cwd: string;
    skipNames: SkipNames;
}): void => {
    const { absPath, parentChain, ignoreFiles, results, followSymlinks, listSymlinks, visitedRealPaths } = options;
    // `stat` resolves symlinks. With followSymlinks, a path that points at a
    // directory through a link is walked. Without it, walkSync does not call
    // this function for a link. The ignore check uses absPath, never the resolved target.
    let info;
    try {
        info = statSync(toFileSystemPath(absPath));
    } catch (error) {
        const code = (error as NodeJS.ErrnoException).code;
        if (code === "ENOENT" || code === "EACCES") return;
        throw error;
    }
    if (info.isDirectory()) {
        // Same defensive ignore check as the file branch below: a literal
        // directory path explicitly passed by the user is still subject
        // to the cascade, so we don't descend into e.g. `node_modules`
        // when the caller asked us to walk it directly.
        if (isIgnoredByChain(parentChain, absPath, true)) return;
        if (isBelowSkippedDirectory(options.skipNames, options.cwd, absPath, true)) return;
        walkSubdir(absPath, parentChain, null, {
            ignoreFiles,
            cwd: options.cwd,
            skipNames: options.skipNames,
            patternRoot: absPath,
            matcher: options.matcher,
            results,
            followSymlinks,
            listSymlinks,
            visitedRealPaths,
        });
    } else if (info.isFile()) {
        if (isIgnoredByChain(parentChain, absPath, false)) return;
        if (options.isExcluded) return;
        if (isSkippedFile(options.skipNames, path.basename(absPath))) return;
        if (isBelowSkippedDirectory(options.skipNames, options.cwd, absPath, false)) return;
        results.push(toPosix(absPath));
    }
};

/**
 * Walk the file system rooted at `options.cwd`, returning POSIX-form
 * absolute paths of files that match `options.patterns` (or every file when
 * `patterns` is omitted), with `.gitignore`-style cascade applied per the
 * given `ignoreFileNames`.
 */
export const walkSync = (options: WalkOptions): string[] => {
    const cwd = path.resolve(options.cwd);
    const ignoreFiles = options.ignoreFileNames ?? [];
    const ignoreRules = options.ignoreRules ?? [];
    const rootChain = createRootIgnore(cwd, ignoreRules[0] ?? [], options.ignoreCase === true, ignoreRules.slice(1));
    const skipNames = createSkipNames(options);
    const results: string[] = [];
    const followSymlinks = options.followSymlinks !== false;
    const listSymlinks = !followSymlinks && options.listSymlinks === true;
    // Shared across all groups so two patterns under the same job don't
    // re-enter the same symlinked directory twice.
    const visitedRealPaths = new Set<string>();
    const dot = options.dot === true;
    const { groups, exclusions } = groupPatterns(cwd, options.patterns, options.noGlob);
    const exclusionPatterns = exclusions.map(({ pattern, source }) =>
        forSource(source, () => compileGlobStepper(pattern, { dot })),
    );
    const isExcluded = (pathFromCwd: string): boolean =>
        exclusionPatterns.some((exclusion) => exclusion.test(pathFromCwd));
    for (const group of groups) {
        const literalEntries = group.matchPatterns.filter((p) => p === "");
        const globPatterns = group.matchPatterns.filter((p) => p !== "");
        const compiledPatterns = compilePatterns(globPatterns, group.sources, dot);
        // Without followSymlinks, a link named in a pattern is handled as a link found in a directory:
        // it is not followed. `listSymlinks` lists the link itself when it is named as a path.
        if (!followSymlinks) {
            const linked = symlinkOnPath(cwd, group.rootDir);
            if (linked !== null) {
                if (linked === "self" && listSymlinks && literalEntries.length > 0) {
                    const linkFromCwd = toPosix(path.relative(cwd, group.rootDir));
                    const parentChain = seedAncestorIgnore({
                        rootIg: rootChain,
                        cwd,
                        targetDir: path.dirname(group.rootDir),
                        ignoreFiles,
                    });
                    if (
                        !isIgnoredByChain(parentChain, group.rootDir, false) &&
                        !isExcluded(linkFromCwd) &&
                        !isSkippedFile(skipNames, path.basename(group.rootDir)) &&
                        !isBelowSkippedDirectory(skipNames, cwd, group.rootDir, false)
                    ) {
                        results.push(toPosix(group.rootDir));
                    }
                }
                continue;
            }
        }
        if (literalEntries.length > 0 && globPatterns.length === 0) {
            const parentDir = path.dirname(group.rootDir);
            const seededChain = seedAncestorIgnore({
                rootIg: rootChain,
                cwd,
                targetDir: parentDir,
                ignoreFiles,
            });
            const fileFromCwd = toPosix(path.relative(cwd, group.rootDir));
            handleStaticPath({
                absPath: group.rootDir,
                parentChain: seededChain,
                ignoreFiles,
                results,
                followSymlinks,
                listSymlinks,
                visitedRealPaths,
                matcher: createFileMatcher(null, exclusionPatterns, cwd, group.rootDir),
                isExcluded: isExcluded(fileFromCwd),
                cwd,
                skipNames,
            });
            continue;
        }
        // The directory of a glob pattern can be a file, as `README.md` of `{src,README.md}/**`,
        // or it can be below a file. Then the pattern matches nothing.
        if (globPatterns.length > 0 && literalEntries.length === 0 && !isDirectory(group.rootDir)) continue;
        if (isBelowSkippedDirectory(skipNames, cwd, group.rootDir, true)) continue;
        const seededChain = seedAncestorIgnore({
            rootIg: rootChain,
            cwd,
            targetDir: group.rootDir,
            ignoreFiles,
        });
        // A `""` sentinel in matchPatterns means the user supplied a
        // literal directory whose intent is "include every file under
        // here". When mixed with sibling glob patterns at the same root,
        // the literal subsumes them — so the matcher is null
        // (= match every file). Without this, a call like
        // `walk({ patterns: ["src", "src/**/*.ini"] })` would silently
        // drop `src/c.ts` because only the glob ran.
        const matcher = createFileMatcher(
            literalEntries.length > 0 ? null : compiledPatterns,
            exclusionPatterns,
            cwd,
            group.rootDir,
        );
        walkSeeded(group.rootDir, seededChain, {
            ignoreFiles,
            cwd,
            skipNames,
            patternRoot: group.rootDir,
            matcher,
            results,
            followSymlinks,
            listSymlinks,
            visitedRealPaths,
        });
    }
    // One group does not find a file twice
    return groups.length === 1 ? results : [...new Set(results)];
};

/**
 * Promise-based version of {@link walkSync}.
 *
 * The walk itself runs synchronously. Reading directories with the
 * promise-based `fs` API costs a thread-pool round trip and a promise per
 * directory and entry, which made the walk around 10x slower than the
 * synchronous one on a repository with ten thousand files.
 * I/O errors are reported as a rejected promise.
 */
export const walk = async (options: WalkOptions): Promise<string[]> => {
    return walkSync(options);
};
