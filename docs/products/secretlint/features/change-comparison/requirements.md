# Change comparison

[日本語](requirements.ja.md)

## About this document

The change comparison runs two builds of Secretlint, the base (such as `main`) and the head (a pull request), on the same files, and shows the differences: the work of each pattern, the findings, and the run time.
It lets the author, an AI agent, and a reviewer notice a large change from a new rule or a changed rule before the change is merged.
One script does the comparison. A developer and an AI agent run it locally, and CI runs the same script for each pull request and puts its output in the job summary.
The parent Product is [Secretlint](../../product.md). The numbers of a run come from [Performance profile](../performance-profile/requirements.md).

### Scope

- The comparison script: its inputs, the sets of files it uses, and its output as Markdown and JSON
- The CI job that runs the script for a pull request, including a pull request from a fork
- A comment on the pull request when the findings on many public repositories change
- The instruction for AI agents to run the script and to put its output in the pull request

### Out of scope

- Deciding if a change is acceptable. The comparison shows differences; a person decides.
- Failing CI because of a difference. CI shows the result and does not fail on it.
- A comment on a pull request from a fork. The job summary has its result.
- A history of results on `main`. It can be added later on top of the output of this feature.
- Measuring the run time many times by Secretlint itself. A benchmark tool such as hyperfine does it.
- The existing benchmark of `master` (`benchmark.yml`).

## User stories

### See what a rule change does before opening a pull request

As an author of a rule or an AI agent that changes a rule, I want one command that compares my branch with `main` so that I can put the differences in the description of the pull request.

**Acceptance criteria:**

Scenario: When the head adds a pattern, the output shows the work of the new pattern

- Given: The head adds a rule with a pattern that `main` does not have, and the base is `main`.
- When: The author runs the comparison script with the small set of files.
- Then: The Markdown output has a row for the new pattern with its number of runs and matches in the base (none) and in the head.

Scenario: When the head does not change the lint, the output says that nothing changed

- Given: The head changes only documentation.
- When: The author runs the comparison script.
- Then: The output says that the work of the patterns and the findings are the same, and it shows the run time of the base and the head without a warning.

### Notice a large change in a pull request from someone else

As a maintainer who reviews a pull request from a fork, I want CI to run the comparison so that I do not need to build and benchmark the pull request locally.

**Acceptance criteria:**

Scenario: When a pull request changes the code of the lint, CI puts the comparison in the job summary

- Given: A pull request from a fork changes a built-in rule.
- When: CI runs for the pull request.
- Then: The job summary has the Markdown output of the comparison, and the run has the JSON output as an artifact. CI passes or fails only by the other checks.

Scenario: When the code of a pull request is malicious, it gets no secret and no write access

- Given: A pull request from a fork changes the comparison script to print the environment and to push to the repository.
- When: CI runs the comparison for the pull request.
- Then: The job has no secret of the repository and a token that can only read. The push fails, and nothing outside the run is changed.

Scenario: When a pull request changes only files that do not affect the lint, the comparison does not run

- Given: A pull request changes only Markdown files under `docs/`.
- When: CI runs for the pull request.
- Then: The comparison job is skipped.

### Notice a change of the findings on many repositories

As a maintainer who reviews a change of a rule, I want to be told when the findings on many public repositories change so that I notice a false positive or a missed secret that the tests do not have.

**Acceptance criteria:**

Scenario: When the findings change, the pull request gets a comment

- Given: A pull request from a branch of the repository changes a rule so that it reports fewer values in the public repositories.
- When: CI runs for the pull request.
- Then: The pull request has one comment with the number of added and removed findings of each rule, and the repository, the file, and the line of the findings. The comment does not have the value of a finding.

Scenario: When the findings do not change, the pull request gets no comment

- Given: A pull request from a branch of the repository does not change the findings, and it has no comment of an earlier push.
- When: CI runs for the pull request.
- Then: No comment is added.

Scenario: When a later push removes the difference, the comment says so

- Given: A pull request has the comment of an earlier push, and a new push makes the findings the same as the base.
- When: CI runs for the new push.
- Then: The same comment now says that the findings did not change. No second comment is added.

Scenario: When the pull request is from a fork, the job summary has the difference

- Given: A pull request from a fork changes the findings.
- When: CI runs for the pull request.
- Then: The job summary has the added and removed findings, and the pull request gets no comment.

Scenario: When a repository disappeared, CI does not fail

- Given: One of the public repositories was deleted.
- When: CI runs for a pull request.
- Then: The other repositories are compared, the job summary has the name of the skipped repository, and the deleted repository is not a difference of the findings.

### Read the comparison from an AI agent

As an AI agent that reviews a pull request or investigates a slowdown, I want the comparison as JSON so that I can read the numbers without parsing a table.

**Acceptance criteria:**

Scenario: When the comparison finishes, the JSON has the base, the head, and the differences

- Given: The comparison has run.
- When: The agent reads the JSON output.
- Then: The JSON has the commits of the base and the head, the set of files, the work of each pattern in each build, the findings that only one build has, and the run times.

### Measure on a large repository

As a developer of the core, I want to run the comparison on repositories of about 1,000, 7,000, 20,000, and 100,000 files so that I can see how a change scales.

**Acceptance criteria:**

Scenario: When a larger set is selected, the script prepares the repository at a fixed commit

- Given: The set of about 100,000 files (the Linux kernel) is selected and is not on the machine.
- When: The developer runs the comparison script with that set.
- Then: The script downloads the repository at the commit that the script defines, and the next run uses the downloaded files without downloading them again.

### Watch the startup, the memory, and the binary

As a maintainer who releases the npm package and the single-executable binary, I want the comparison to show the time to start, the peak memory, and the size of the binary, so that a release does not become slower or larger without notice.

**Acceptance criteria:**

Scenario: When a pull request changes the code of the lint, the job summary has the npm package and the binary

- Given: A pull request changes the code of the lint.
- When: CI runs for the pull request.
- Then: The job summary has a row of the tiny set and rows of the larger sets for the npm package and for the binary, with the run time and the peak memory of the base and the head. It has the size of the binary of the base and the head.

Scenario: When the developer selects the binary, the script builds and compares the binaries

- Given: Bun is on the machine.
- When: The developer runs the comparison script with the binary as the target.
- Then: The script builds the binary of the base and the head for the platform of the machine, and compares them in the same way as the npm package.

## KPIs

None. No metric is defined for this feature.

## Functional requirements

### Comparison script

**Overview:** Builds or uses two builds of Secretlint, runs both on the same set of files, and writes the differences.

**Input:** The base (a Git ref, `main` by default), the head (the working tree by default), the target (the npm package by default, or the binary), and the set of files.

**Output:** Markdown on the standard output, and JSON in a file.

#### Applicable conditions

##### What is compared

| Item | Source | Why |
| --- | --- | --- |
| Work of each pattern | The profile of each build: how many times each pattern ran and matched | The same files give the same numbers in each run, so a difference is a change of the code, not noise. A new pattern with many runs and no matches shows that its keywords are too common |
| Findings | The lint results of each build | A rule change that adds many findings is likely to add false positives. Secretlint prefers fewer false positives |
| Run time | Each build runs several times on the same machine, one build after the other | It is the time that a user sees. It changes between runs, so only a large ratio is shown as a warning |
| Startup and peak memory | The profile of each build | They show a change that the run time of a large set hides. They are values of one run, so they are shown without a mark |
| Size of the binary | The files of the binaries, when the target is the binary | A user downloads the file |

The output starts with what changed, so a reader sees at a glance whether anything changed, and then shows the details. It also shows the profile of the base and the head side by side in one place, so a reader can see where the time goes without running the profile again. The times of the profile come from one run, so they are shown for reading and do not decide what changed.

The output does not include the value of a secret: a finding is shown by the rule id, the file, and the line.

##### Sets of files

The sets are repositories at fixed commits, so the base and the head and two runs on different days lint the same files.

| Set | Repository | Files |
| --- | --- | --- |
| tiny | One file of `examples/benchmark/targets`. The run time is almost only the time to start | 1 |
| small | `examples/benchmark/targets` (in this repository) | about 600 |
| medium | facebook/react | about 7,300 |
| large | microsoft/vscode | about 21,000 |
| huge | torvalds/linux | about 97,000 |
| repositories | 300 public repositories | about 480,000 |

CI uses all sets. A local run uses all sets except repositories, which needs several GB of disk, unless the developer names it. A developer can also select some of the sets for a quicker local run.
A set that is not on the machine is downloaded at its commit without the history of the repository, so preparing all sets takes a short time once.

The configuration of the lint is the canary preset, so new rules are included.

##### Repositories set

One repository has few kinds of secrets, so it shows few changes of a rule. The repositories set has many repositories to compare the findings. The run time of this set is not measured.

- The repositories are public, are used by many people, and are not archived, so they are unlikely to disappear.
- They include repositories where the built-in rules find a value in a test or a document, because popular repositories alone are checked by few of the rules.
- A repository where a rule finds a value that looks like a real secret is not in the set, except the test data of a secret scanner.
- A repository that can not be downloaded is skipped for both the base and the head, and the output has its name and the reason.

##### Run time

The script shows the median time of each build and the ratio of the head to the base.
A ratio of 1.3 or more, or 0.77 or less, is marked as a large change. A smaller ratio is shown without a mark, because the run time on a shared machine changes by more than 10% between runs.

#### Exceptional behavior

##### A build fails

The script stops and prints which build failed. No partial comparison is written.

##### The run time can not be measured

The tool that measures the run time is not on the machine. The script compares the work of the patterns and the findings, and it says that the run time was not measured.

##### No repository of the repositories set can be downloaded

Nothing was compared, so the script stops with an error. It does not say that the findings are the same.

### CI job

**Overview:** Runs the comparison script for a pull request and puts the output in the job summary.

**Input:** A pull request that changes the code that the lint runs, its dependencies, or the comparison itself.

**Output:** The job summary with the Markdown output, and an artifact with the JSON output.

#### Applicable conditions

The job runs the code of the pull request without any secret of the repository and with permission only to read the repository, so the code of a pull request from a fork can not get a secret or change the repository.
The base is the base branch of the pull request. CI compares the sets of the npm package in separate jobs, and the binary in one more job, so they run in parallel, and a set that can not run does not hide the results of the other sets. The job summary of each job has the comparison of its set.
The job does not fail because of a difference. It fails only if the comparison can not run.

#### Exceptional behavior

##### The comparison can not run

The job fails with the error, and the other checks of the pull request are not affected.

### Comment on the pull request

**Overview:** Tells the reviewers that the findings of the repositories set changed.

**Input:** The JSON output of the repositories set.

**Output:** One comment on the pull request.

#### Applicable conditions

A comment is added only when the findings differ, so a comment always means that there is something to look at. A pull request has at most one such comment, and each push updates it.
The comment has the number of added and removed findings of each rule, and the rule, the repository, the file, and the line of the findings. It does not have the value of a finding.
A pull request from a fork gets no comment, because its token can only read.

#### Exceptional behavior

##### The comparison has no result

No comment is added or updated. The comment has the commits that it compared, so a reader can see that it is of an earlier push.

##### The findings are too many for a comment

The comment has the numbers of each rule and a link to the run, which has all findings.

### Instruction for AI agents

**Overview:** AGENTS.md tells an AI agent to run the comparison script for a change of a rule or of the code of the lint, and to put the Markdown output in the description of the pull request.

## Data requirements

### Required data

- **Comparison result:** the commits of the base and the head, the set of files, the work of each pattern, the findings by rule id, file, and line, and the run times. It is written for each run and is kept as an artifact of CI for the retention period of the repository.
- **Downloaded repositories:** the files of a set at its fixed commit, kept on the machine to be reused.

### Relationships

A comparison result has two profiles of [Performance profile](../performance-profile/requirements.md), one for each build.

### Personal information

None is collected. The result has file paths and rule ids of public repositories, and no value of a secret.

## External service dependencies

- **GitHub Actions**
  - **Related user stories:** Notice a large change in a pull request from someone else; Notice a change of the findings on many repositories; Read the comparison from an AI agent
  - **Reason for dependency:** It runs the comparison for each pull request and keeps the JSON output as an artifact
  - **Contractual and usage decisions:** The job uses the hosted runners that the other checks of the repository use. The comparison runs two builds of the npm package in five jobs and of the binary in one job, so it adds runner time to a pull request that changes the code of the lint
- **GitHub**
  - **Related user stories:** Notice a large change in a pull request from someone else; Notice a change of the findings on many repositories; Measure on a large repository
  - **Reason for dependency:** The sets other than tiny and small are public repositories on GitHub, downloaded at their fixed commits. The comment is on a pull request of GitHub
  - **Contractual and usage decisions:** Only public repositories are downloaded. Their files are linted and not redistributed

## Security considerations

The code of a pull request from a fork is run by the CI job, so the job must not have anything that the code can steal or change: no secret of the repository, and a token that can only read.
A job that has a secret or write access, such as one that comments on the pull request, must not run the code of the pull request, and must treat the output of the comparison as untrusted data.
The output must not have the value of a secret, because the job summary, the artifact, and the comment can be read by anyone who can read the repository.
The list of the repositories must not say which repository has a finding or why it was chosen, because that would point to values in the repositories of other people.

## Open questions

None.
