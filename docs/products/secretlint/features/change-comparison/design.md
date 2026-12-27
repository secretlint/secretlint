# Change comparison design

[日本語](design.ja.md)

## About this document

This document designs [Change comparison](requirements.md) of [Secretlint](../../product.md): how one script builds the base and the head, prepares the sets of files, runs both builds, and writes the differences, and how CI runs it for a pull request without giving the code of the pull request any secret or write access.

### Audience

People and agents who implement or change the comparison script, its CI workflow, or the sets of files.

### Prerequisites

- [Performance profile](../performance-profile/requirements.md): the JSON summary of `--profile --format json`
- [Result output](../result-output/requirements.md): `--format json` and `--output`
- GitHub Actions: the `pull_request` event, `permissions`, the job summary (`GITHUB_STEP_SUMMARY`), and artifacts

### Outside this document

- The meaning of the numbers of the profile. They belong to Performance profile.
- The benchmark of `master` in `benchmark.yml`. It is not changed.
- A history of results. It is out of scope of the Requirements.

## Implementation approach

The deliverables are:

- `examples/benchmark/compare.mjs`: the comparison script. It is in the private benchmark package, next to the small set (`targets/`) and the configuration of the lint (`.secretlintrc.json`, the canary preset). The root `package.json` has `"compare": "node examples/benchmark/compare.mjs"`.
- `examples/benchmark/compare-sets.json`: the sets of one repository (medium, large, and huge), each with its repository URL and the commit.
- `examples/benchmark/repositories.json`: the repositories of the repositories set, as an object from `<owner>/<name>` to the commit. It has no other field, so it does not say why a repository was chosen.
- `examples/benchmark/comment-findings.mjs`: the script that comments on the pull request. It reads the JSON output of the comparison.
- `examples/benchmark/findings-markdown.mjs`: the table of findings, which both scripts use.
- `.github/workflows/profile-benchmark.yml`: the CI workflow.
- A line in `AGENTS.md` that tells an agent to run `pnpm run compare` and to paste its Markdown output into the description of the pull request.

The script uses only the built-in modules of Node.js, so it runs on a fresh checkout without installing a package, and the same file compares any two commits.

The main flow of the script is:

1. **Builds.** The head is the working tree. The script runs `pnpm run build` in it unless `--no-build` is given. The base is a commit: the script resolves `--base` (default `origin/main`, or `main` when there is no remote branch) to a commit, and creates a detached worktree of it in the cache directory with `git worktree add`. It runs `pnpm install --frozen-lockfile` and `pnpm run build` there. A worktree of the same commit that has been built is reused.
   With `--target binary`, the script also runs `bun run build-binary` of each build in `publish/binary-compiler`, and runs the binary of the platform instead of `node` with the CLI in the next steps. The binary of the base is kept with its worktree.
2. **Sets.** The tiny set is one `README.md` in `examples/benchmark/targets` of the head. The small set is `examples/benchmark/targets` of the head. For another set, the script creates a directory in the cache directory, runs `git init`, `git fetch --depth 1 <url> <commit>`, and `git checkout FETCH_HEAD`, and writes a marker file when the checkout is complete. A directory with the marker is reused, so a set is downloaded once. `--set` selects the sets, separated by commas; the default is all sets except repositories.
   For the repositories set, the script downloads `https://codeload.github.com/<owner>/<name>/tar.gz/<commit>` with `fetch`, 12 repositories at a time, and extracts each with `tar` into `<owner>/<name>` of one directory. An archive is one request without Git data, so many repositories take less time than with Git. A repository is extracted in another directory and then renamed, so its directory exists only when it is complete, and the next run downloads only the missing ones. The name of the directory of the set has a hash of the list, so a changed list does not use the files of the old one. A connection error, a timeout of 60 seconds, HTTP 429, and HTTP 5xx are tried 3 times; another status, such as 404, is not tried again. A repository that failed is recorded with the reason and is skipped. Both builds lint the same directory once, so a skipped repository is missing for both and is not a difference.
3. **Lint runs.** For each set and each build, the script runs the CLI of the build once in the directory of the set:
   `node <build>/packages/secretlint/bin/secretlint.js "**/*" --secretlintrc <head>/examples/benchmark/.secretlintrc.json --profile --format json --output <tmp>/results.json`.
   With `--profile`, the standard output is the profile as JSON and `--output` gets the lint results, so one run gives both. The number of line tests of the profile is not compared: with worker threads, it depends on which thread reads which file (measured on vscode: 18,993 and 18,955 in two runs of the same build). The runs and the matches of a pattern are the same in every run. Both builds use the configuration file of the head, and each build resolves the canary preset to its own rules.
4. **Run time.** The repositories set has no run time. For another set, when `hyperfine` is on `PATH`, the script runs `hyperfine --shell none --warmup 1 --runs <n> --export-json <tmp>/time.json` in the directory of the set with the two commands of the lint without `--profile` (`--format json --output /dev/null`): first all runs of the base, then all runs of the head. The exit status is 0 with `--output` even when the lint finds a secret, so another status is a failure and stops the comparison. hyperfine runs the commands without a shell, so the same quotes work on every platform. Each argument of the commands is quoted, so the glob is passed to Secretlint as it is and a path with a space works. The default runs are 30 for tiny, 10 for small and medium, 5 for large, and 3 for huge; `--runs` overrides them.
5. **Differences.** The script compares the two profiles and the two lint results (see Data model) and writes Markdown to the standard output and JSON to `--json <path>` (default: `compare-result.json` in the current directory).

A build failure, a failure to download a set (for the repositories set, all of its repositories), or a lint run that ends with the exit status 2 stops the script with the exit status 2 and a message that names the build or the set. The script writes no output then. When `hyperfine` is not found, the run time section says that it was not measured, and the exit status is 0.

## Architecture and sequence diagrams

```mermaid
sequenceDiagram
    participant Dev as Developer, agent, or CI
    participant Script as compare.mjs
    participant Git
    participant Base as Base build
    participant Head as Head build
    participant HF as hyperfine
    Dev->>Script: pnpm run compare [--base ref] [--set names]
    Script->>Git: resolve base, worktree add (cache)
    Script->>Base: pnpm install, pnpm run build
    Script->>Head: pnpm run build
    loop each set
        Script->>Git: fetch --depth 1 commit (once per set)
        Script->>Base: secretlint --profile --format json --output
        Script->>Head: secretlint --profile --format json --output
        Script->>HF: base runs, then head runs
    end
    Script-->>Dev: Markdown (stdout), JSON (--json)
```

In CI, a job without write access runs the code of the pull request, and another job writes the comment:

```mermaid
sequenceDiagram
    participant Compare as Job repositories (read-only)
    participant Artifact
    participant Comment as Job comment (pull-requests: write)
    participant PR as Pull request
    Compare->>Compare: compare.mjs --set repositories
    Compare->>Artifact: JSON
    Artifact->>Comment: JSON (untrusted data)
    Comment->>Comment: comment-findings.mjs of the base branch
    Comment->>PR: find the comment of an earlier push
    alt there is a comment
        Comment->>PR: update it
    else the findings differ
        Comment->>PR: add a comment
    end
```

Each set of the npm package is one job of a matrix, with the tiny set in the job of the small set, and the binary is one job. Each job builds both builds, because sharing a build between jobs would mean uploading the packages and their `node_modules` as an artifact, which is much larger than the source, and every job would wait for one build job.

## Data model and ER diagrams

The JSON output:

```ts
type CompareResult = {
    base: { ref: string; commit: string };
    head: { commit: string; dirty: boolean };
    sets: SetResult[];
    binarySize?: { base: number; head: number }; // bytes, only when the target is the binary
};
type SetResult = {
    target: "node" | "binary";
    name: "tiny" | "small" | "medium" | "large" | "huge" | "repositories";
    repository: string | null; // null for tiny, small, and repositories
    commit: string | null;
    label: string | null; // the label in compare-sets.json; null for tiny, small, and repositories
    repositories?: { repository: string; commit: string; skipped: string | null }[]; // only for repositories. skipped: why it was not compared
    files: { base: number; head: number };
    patterns: PatternDiff[]; // only the patterns whose numbers differ
    rules: RuleDiff[]; // the number of files of each rule, only when it differs
    keywordGuards: GuardDiff[]; // only when it differs
    findings: { added: Finding[]; removed: Finding[]; base: number; head: number };
    profiles: { base: ProfileReport; head: ProfileReport }; // the output of `--profile --format json` of each build
    time: { base: Stats; head: Stats; ratio: number; mark: "slower" | "faster" | null } | null; // null when not measured
};
type PatternDiff = {
    id: string; // "<ruleId>#<index>"
    pattern: string;
    base: { runs: number; matches: number } | null; // null: the pattern did no work, or does not exist
    head: { runs: number; matches: number } | null;
};
type Finding = { ruleId: string; messageId: string; file: string; line: number }; // file is relative to the set
type Stats = { median: number; mean: number; stddev: number; runs: number }; // milliseconds
type ProfileReport = SecretLintProfileReport; // packages/secretlint/src/profile-report.ts; the paths of slowestFiles are relative to the set
```

A pattern is identified by `<ruleId>#<index>`, the id that the profile uses. Only the counts are compared: the times of the profile are not, because they change between runs. A pattern that is missing from one profile did no work there (the profile lists only the patterns that ran or tested a line), and it is shown as `-`.

Findings are compared as multisets of `ruleId`, `messageId`, file, and line. The message text is not used, because it can contain the secret.

`mark` is `slower` when `ratio >= 1.3`, `faster` when `ratio <= 0.77`, and otherwise `null`. `ratio` is the median of the head divided by the median of the base.

The Markdown output starts with the heading "Profile and benchmark: base vs head" and the linked commits of the base and the head. With more than one set, a table follows with one row for each set: the result (`✅ No change` or what changed), the run time, and the number of findings. Then it has, for each set, in this order:

1. A heading with the set, the commit, and the number of files.
2. One line that says what changed: `✅ No change in findings and pattern work` with the ratio of the run time, or `⚠️ Changed:` with the list of what changed (findings, pattern work, files of rules, keyword guards, or a slower run time).
3. Only when repositories were skipped: how many, and the name and the reason of each.
4. A summary table of the base, the head, and the change: the run time with the ratio and a mark (`⚠️ slower` or `faster`), the findings, the files, the sum of the pattern runs, the sum of the pattern matches, and the places where the guard of a keyword was met. The places where a keyword with a guard was found are not compared, because the profile estimates them.
5. Only when they differ: the patterns, the rules, and the keyword guards that differ, and the added and removed findings, at most 50 rows each. A finding of the repositories set is a link to the line of the file at the commit.
6. One profile section with the base and the head side by side: the time of each phase, the top 10 rules and the top 10 patterns by the time of the head (time, ratio, files or runs and matches of each build), and the slowest files of the head. A ratio is shown only when one of the times is 1 ms or more, and it is marked `⚠️` when the head is 1.3x or more and 5 ms or more slower.

The commits of the base, the head, and each set are links to the commit on GitHub. The times of the profile come from one run and are only for reading; the run time of the summary is the measured one, and the profile marks are not in the one-line verdict. The JSON has all rows.

## APIs and interfaces

### Command

```
pnpm run compare [--base <ref>] [--target node|binary] [--set tiny,small,medium,large,huge,repositories] [--runs <n>] [--json <path>] [--cache-dir <dir>] [--no-build]
```

- `--base`: a Git ref or commit. Default: `origin/main`, else `main`.
- `--target`: what runs the lint. `node` is the npm package, and `binary` is the single-executable binary, which needs Bun. Default: `node`.
- `--set`: the sets. Default: all except repositories.
- `--runs`: the runs of each command for hyperfine, for every set.
- `--json`: the path of the JSON output.
- `--cache-dir`: where the base worktree and the sets are kept. Default: `$XDG_CACHE_HOME/secretlint-compare`, or `~/.cache/secretlint-compare`. It is outside the repository, so the formatter, the lint of the repository, and the pnpm workspace do not see it.
- `--no-build`: do not build the head (it is already built).
- `--render <json>`: print the Markdown of the JSON outputs of earlier runs as one comparison, and build or lint nothing. It is repeated for each JSON output. The outputs must have the same base and head commits.

Exit status: 0 when the comparison is written, whatever the differences are; 2 when it can not run.

### CI workflow

`.github/workflows/profile-benchmark.yml`:

- `on: pull_request` with `paths`: `packages/**`, `examples/benchmark/**`, `package.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml`, `.github/workflows/profile-benchmark.yml`, and `!**/*.md`.
- `permissions: contents: read` for the workflow. Only the job `comment` also has `pull-requests: write`. No step uses `secrets`.
- The job `compare` with a matrix of a name, sets, and a target, and `fail-fast: false`: `small` (tiny and small), `medium`, `large`, `huge`, and `repositories` for the npm package, and `binary` (tiny, medium, and large) for the binary, on `ubuntu-latest`, `timeout-minutes: 30`. The name of the matrix is the name of the job, so a check of the pull request reads `Profile and benchmark / medium`.
- Steps: checkout with `persist-credentials: false` and `fetch-depth: 0` (the base commit is needed); pnpm and Node.js as in `test.yml`; `sudo apt-get install -y hyperfine`; `pnpm install --frozen-lockfile`; then the script with the target and the sets of the matrix (its Markdown goes to the log); then the JSON uploaded as the artifact `profile-benchmark-<name>`.
- The job `summary` (`Profile and benchmark / summary`) runs after the jobs of the sets, also when one of them failed. It downloads the JSON outputs and appends the Markdown of `--render` with all of them to `$GITHUB_STEP_SUMMARY`, so the summary of the run has one comparison with all sets. It says so when a set has no result.
- The job `comment` (`Profile and benchmark / comment`) runs after the jobs of the sets, only when the head of the pull request is a branch of the same repository. It checks out the base branch, downloads the JSON of the repositories set, and runs `comment-findings.mjs`. It does nothing when there is no JSON, or when the base branch does not have the script.
- The base commit is passed through an environment variable from `github.event.pull_request.base.sha`, not written into the shell command.

### Comment

`comment-findings.mjs <json>` reads the pull request from the environment variables `GITHUB_REPOSITORY`, `PULL_REQUEST_NUMBER`, and `HEAD_SHA`, and uses the REST API with `GITHUB_TOKEN`.

- The body starts with the HTML comment `<!-- secretlint-repository-findings -->`. The comment of an earlier push is the one of `github-actions[bot]` that starts with it. Checking the author keeps a comment of someone else with the same text from being edited.
- When the findings differ, the body has the number of added and removed findings, the commits (the head is merged into the base branch for the comparison), a link to the run, the numbers of each rule, and the tables of the findings, folded, at most 50 rows each. When the body is longer than 60,000 characters (GitHub accepts 65,536), the tables are left out.
- When they do not differ, the comment of an earlier push is changed to say so. Without such a comment, nothing is written.

A new push cancels the run of the earlier push (`concurrency`), so an older result does not replace a newer one.

### AGENTS.md

A line in Quick Reference: when a change touches a rule or the code of the lint, run `pnpm run compare` (or `--set small,medium` for a quick check) and paste the Markdown output into the description of the pull request.

## External service integration

- **GitHub Actions**: runs the workflow and keeps the artifact for the retention period of the repository. No token other than the default `GITHUB_TOKEN` is used. It is read-only in the jobs that run the code of the pull request, and `compare.mjs` does not use it.
- **GitHub (REST API)**: `comment-findings.mjs` lists, adds, and updates the comments of the pull request. A failure fails only the job `comment`.
- **GitHub (archives over HTTPS)**: the repositories set. No token is used.
- **GitHub (git over HTTPS)**: the sets are fetched by commit with `git fetch --depth 1`, which GitHub allows for a commit of a public repository. A fetch failure stops the script with the exit status 2. Measured on 2026-11-14 (4 vCPU cloud machine): react 3 s, vscode 10 s, linux 21 s.
- **hyperfine**: installed with apt in CI. Optional locally.

## Data handling

The sets are public repositories at fixed commits:

| Set | Repository | Commit | Files (git ls-files) |
| --- | --- | --- | --- |
| tiny | `examples/benchmark/targets/js-primer/README.md` | (the head) | 1 |
| small | `examples/benchmark/targets` | (the head) | about 600 |
| medium | https://github.com/facebook/react | `61aa00df822d0eb76d0362eb8b6fdd3527693efe` (v19.3.1) | 7,222 |
| large | https://github.com/microsoft/vscode | `69047191fc427f2f92828279aae1d90d8eeda7ab` (1.146.0) | 21,005 |
| huge | https://github.com/torvalds/linux | `c03c1a14507dfaf8b856c2608f9ac216021fc222` (v7.3) | 96,080 |

The repositories set is `repositories.json`. The repositories were chosen with these conditions, and a replacement should meet them too:

- 500 stars or more, not archived, and not a fork
- The archive is under 20 MB, so one repository does not take most of the time
- With the canary preset, the findings are only in tests, examples, or documents, except for the test data of secret scanners
- Together, they have a finding of as many of the built-in rules as possible

A commit is changed only in a pull request of its own, so the comparison of a pull request never mixes a change of a set with a change of the code. The cache directory is kept until the user deletes it. Two comparisons can share the cache directory. The script prepares an entry of the cache (a base build or a set) while it holds a lock directory `<entry>.lock` with its process id, and checks the marker again after it gets the lock. When the lock is held by a running process, the other comparison ends with an error and does not touch the entry. The script never removes a lock that it did not make. A lock left by a comparison that was killed stays, and the error tells the user to remove it. The temporary files of a run (results and times) are deleted when the script ends; only the JSON output stays.

The lint results of a build are read only for `ruleId`, `messageId`, the file, and the line. The message, which can contain the secret, is not written to any output.

## Authentication and authorization notes

The jobs that run the code of the pull request have the read-only `GITHUB_TOKEN` and no secret. `actions/checkout` does not keep the token in the Git configuration (`persist-credentials: false`), so the code of the pull request can not use it to push.

## Security considerations

The workflow runs the code of the pull request, including a pull request from a fork, so it uses `pull_request` and not `pull_request_target`: GitHub gives a pull request from a fork no secret and a read-only token on `pull_request`. The job `comment` is the only one with write access, and it can only write to pull requests. It installs no package and runs the script of the base branch, not of the pull request, so a changed dependency or script of a pull request does not run with the token.
The JSON that it reads comes from a job that ran the code of the pull request, so it is untrusted data. The script checks the form of each commit, repository name, rule id, message id, file, and line, and stops when one is not as expected or when a finding is not in a listed repository. A file name can have any character, so the text of the JSON is written in code spans, where GitHub makes no link, mention, or HTML, and a link is made only to a listed repository on github.com.

The archives of the repositories set are only extracted and linted. No file in them is run.

The base commit and the set names come from the event and the matrix, and they are passed through environment variables, so a branch name or a title of a pull request is never part of a shell command.

## Deployment notes

None. The workflow starts with the first pull request that changes the code of the lint after it is merged. A pull request opened before that runs the workflow of its own head.

## Alternatives considered

### Label-gated `pull_request_target`

It could post a comment directly, but it gives the code of the pull request the secrets and a write token, and GitHub Security Lab calls label gating a temporary fix with a race condition (https://securitylab.github.com/resources/github-actions-preventing-pwn-requests/). Not chosen.

### Time from the profile instead of hyperfine

The profile has the total time of one run, but one run changes by more than 10% on a shared machine, and repeating runs is the job of a benchmark tool (Performance profile, out of scope). Not chosen.

### Building once and sharing the builds between the jobs

It saves the build in each job, but the artifact would have the packages and their `node_modules`, and the jobs would wait for one build job. Not chosen, because the jobs run in parallel.

### Caching the sets in CI

`actions/cache` could keep the sets, but the download takes less than a minute, and a cache shared with pull requests adds a place where the files of a set could be changed. Not chosen.

### CodSpeed or another service

Instruction counting has little noise, but it adds an external service, and measuring a CLI with worker threads in its simulation mode was not verified. Not chosen for now; the counts of the profile already give a comparison without noise.

### Commenting on a pull request from a fork with `workflow_run`

A second workflow on `workflow_run` could comment there too, but it is one more workflow with a write token that reads the output of the code of a fork. The job summary has the same result, so it is not chosen.

### A scheduled run instead of each pull request

It could use more repositories, but a difference would come after the merge, and someone would have to find the change that made it. Not chosen.

## Open questions

None.
