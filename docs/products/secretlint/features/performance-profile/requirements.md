# Performance profile

[日本語](requirements.ja.md)

## About this document

The performance profile shows where the time of a run is spent, so that a slow run can be explained and a slow rule can be found.
The parent Product is [Secretlint](../../product.md).

### Scope

- The summary that `--profile` prints: the time of the cores, phases, rules, patterns, and files
- The summary as JSON
- The cost of the profile for a run with it and a run without it
- The totals that a program gets from the profiler

### Out of scope

- How fast Secretlint lints. This feature measures it and does not define it.
- A CPU profile of the JavaScript engine, such as `node --cpu-prof`. It shows functions, and this feature shows the work of Secretlint: phases, rules, and patterns.
- The lint results and the exit status. They belong to [Result output](../result-output/requirements.md).
- Measuring the run time many times to get stable numbers, with warm-up runs or by repeating the lint in one process. A benchmark tool such as hyperfine does it. The profile explains one run.

## User stories

### See where the time of a run goes

As a developer of Secretlint or a user with a slow run, I want the time of each phase of a run so that I know which part to look at: loading the configuration, searching files, reading files, the scan that all rules share, or formatting.

**Acceptance criteria:**

Scenario: When `--profile` is specified, the summary shows the time of each phase

- Given: A directory has files to lint and a configuration.
- When: The developer runs `secretlint "**/*" --profile`.
- Then: The standard output has the summary and no lint results. The first line has the total time and the number of the linted files. The second line has the startup time and the peak memory. The third line has the number of the cores and the CPU time. The summary has a row for each phase with its total time, its percentage of the total time, and how many times it ran.

Scenario: When the number of files grows, the size of the summary does not grow

- Given: One directory has 10 files and another has 10,000 files.
- When: The developer runs `secretlint "**/*" --profile` in each directory.
- Then: Both summaries have the same sections, and each section has at most 10 rows for rules, patterns, and files.

### See what the cores do and what they wait for

As a developer who makes Secretlint faster, I want to see how much of the time of all cores is work, how much is waiting, and what each wait is for, so that I can choose between making the work cheaper and giving work to a core that waits.

**Acceptance criteria:**

Scenario: When worker threads are used, the summary divides the time of all cores into the work and the waits

- Given: A machine has several cores, and a directory has so many files that worker threads start.
- When: The developer runs `secretlint "**/*" --profile`.
- Then: The summary has a row for each stage of the work and for each reason to wait, with its time, its percentage, and its time for a byte. The rows add up to the time of the run multiplied by the number of the cores. The timeline has a line for the main thread and for each worker thread, and shows when each worker thread started and ended.

Scenario: When no worker thread starts, the cores without a thread are shown as waiting

- Given: A machine has several cores, and a directory has a few small files.
- When: The developer runs `secretlint "**/*" --profile`.
- Then: The row for the wait before a worker thread starts has the time of all cores except the core of the main thread. The timeline has the main thread only.

Scenario: When two builds divide the work between threads in different ways, their profiles have the same stages

- Given: One build starts its worker threads after the files are searched, and another build starts them while the files are searched.
- When: The developer runs `secretlint "**/*" --profile --format json` with each build.
- Then: Both have `coreTime` with the same names of stages, so the difference of each stage and each wait can be calculated.

### Find the rule or the pattern that costs time

As an author of a rule, I want the time of each rule and each pattern, with how many times a pattern ran and how many matches it found, so that I can find a pattern that runs too often and make its keywords more specific.

**Acceptance criteria:**

Scenario: When a rule with patterns runs, the summary shows each pattern that ran

- Given: A file has a keyword of a pattern of an enabled rule.
- When: The developer runs `secretlint` for the file with `--profile`.
- Then: The summary has a row for the pattern with the id of its rule, the index of the pattern in the rule, and its regular expression. The row has the time, the number of runs, the number of matches, and the time and the number of the tests of lines before the run.

Scenario: When a rule is used with a short id in the configuration, the rule and its patterns have the same id

- Given: The configuration enables a built-in rule with a short id such as `@secretlint/aws`.
- When: The developer runs `secretlint` with `--profile`.
- Then: The row of the rule and the rows of its patterns show the id of the rule itself, `@secretlint/secretlint-rule-aws`.

Scenario: When no file has a keyword of a pattern, the pattern is not in the summary

- Given: No linted file has a keyword of a pattern.
- When: The developer runs `secretlint` with `--profile`.
- Then: The summary has no row for the pattern. The time of looking for its keywords is in the phase of the keyword scan, which all rules share.

### Read the profile from a program or an AI agent

As an AI agent or a script that investigates performance, I want all numbers of the profile as JSON so that I can compare runs and choose what to improve without parsing a table.

**Acceptance criteria:**

Scenario: When `--profile` and `--format json` are specified, the summary is JSON with all rules and patterns

- Given: A directory has files to lint and a configuration.
- When: The agent runs `secretlint "**/*" --profile --format json`.
- Then: The standard output is one JSON object that has `total`, `startup`, `peakMemory`, `files`, `bytes`, `cores`, `cpuTime`, `coreTime`, `threads`, `phases`, `rules`, `patterns`, and `slowestFiles`. `rules` and `patterns` have every rule and pattern that ran, in the order of the time. `slowestFiles` has at most 10 files.

Scenario: When `--profile` and `--output` are specified, the lint results go to the file and the summary to the standard output

- Given: A directory has files to lint and a configuration.
- When: The developer runs `secretlint "**/*" --profile --output result.txt`.
- Then: The file has the lint results in the format of `--format`. The standard output has the summary only.

### Pay nothing when the profile is not used

As a user who does not look at the profile, I want a run without `--profile` to be as fast as a run of Secretlint without this feature.

**Acceptance criteria:**

Scenario: When `--profile` is not specified, nothing is recorded and no summary is printed

- Given: A directory has files to lint and a configuration.
- When: The user runs `secretlint "**/*"`.
- Then: The standard output has only the lint results. The profiler has no totals.

Scenario: When `--profile` is not specified, the run time does not change by this feature

- Given: Two builds of Secretlint differ only in the code of this feature, and a directory has thousands of files.
- When: Each build lints the directory many times without `--profile`, in turns.
- Then: The difference of the median run times is within the difference between two series of runs of the same build.

## KPIs

None. No metric is defined for this feature.

## Functional requirements

### Summary of a run

**Overview:** Prints a summary of where the time of the run was spent, instead of the lint results.

**Input:** `--profile`, with the files or the STDIN content to lint. `--format` selects the format of the summary: `json` is JSON, and any other value is text.

**Output:** The summary on the standard output. The lint results are not printed. The exit status is the one of the lint.

#### Applicable conditions

##### What `--profile` changes

A run with `--profile` is for looking at the profile, so the standard output has one document: the summary.
The lint still runs to its end, including the formatter, so the summary has the time of formatting.
With `--output`, the lint results are written to the file as without `--profile`.

##### Sections of the summary

| Section | A row is | Values of a row | Rows in text | Rows in JSON |
| --- | --- | --- | --- | --- |
| Core time | A stage of the work, or a reason to wait | Total time of all cores, percentage of the core time, time for a byte | All that have a time | All that have a time |
| Timeline | A thread: the main thread, or a worker thread | What the thread did in the order of the time | All | All, with the time of each stage |
| Phases | A phase of the run | Total time, percentage of the total time of the command, count | All phases that ran | All phases that ran |
| Threads | A thread that read files, when worker threads were used: the main thread, or a worker thread | Time of the thread, number of files that it read | All | All |
| Rules | A rule that ran for a file | Total time, number of files | 10 with the longest time | All |
| Patterns | A pattern that ran or was tested for a line | Total time, time and number of runs, number of matches, time and number of line tests | 10 with the longest time | All |
| Keywords with a guard | A keyword with a guard that was found | Number of the places where the keyword was found, number of the places where its guard was met | 10 with the most places | All |
| Files | A linted file | Time of the lint of the file, without reading it | 10 with the longest time | 10 with the longest time |

A phase can run in another phase, and the summary shows it with the indent of the name (text) or with `depth` (JSON). The time of a phase includes the phases in it.
The search for files goes on while the lint runs, so these two phases overlap. The core time has this time of the main thread only as the search.

##### Startup and memory

The startup time is the time from the start of the process to the start of the command: the runtime starts and loads the modules. The total time does not include it.
The peak memory is the largest resident set size of the process, with its worker threads.
They have the same meaning in the npm package and in the single-executable binary, so the two can be compared.

##### Core time

The core time is the time of the run, with the startup, multiplied by the number of the cores that the process can use.
Every moment of every core is in one stage, so the stages add up to the core time. A stage is work or a wait:

| Stage | Name in JSON | Kind | Meaning |
| --- | --- | --- | --- |
| Start the runtime and load the modules | `startup` | Work | The time before the command starts |
| Load the config | `load-config` | Work | Find and read the configuration, and load its rules |
| Search files | `search-files` | Work | List the files to lint |
| Set up the rules | `setup-rules` | Work | Create the keywords and the patterns to use from the rules |
| Open files | `open-file` | Work | Open a file and get its size |
| Read files | `read-file` | Work | Read the bytes, and decide if they are text |
| Scan for keywords | `keyword-scan` | Work | Look for the keywords of all rules |
| Check the lines with a keyword | `line-check` | Work | Test the line of a found keyword with the patterns. A pattern whose match can go over a line, or that has no keywords, is tested on the whole content |
| Run the rules | `rules` | Work | Run the patterns and the rules for a file, and report |
| Format the results | `format` | Work | Create the output |
| Other work | `other` | Work | The time of a thread that no other stage has, such as decoding a content and passing files between threads |
| No worker is started | `wait:not-started` | Wait | A core has no thread, because no worker thread is created yet or none is created in the run |
| A worker is starting | `wait:starting` | Wait | A worker thread is created and does not read files yet |
| A worker waits for the search of the files | `wait:files` | Wait | A worker thread has no files, because the main thread has not found the next ones yet |
| A worker waits for the main thread | `wait:main-thread` | Wait | The main thread has too many files that it has not linted |
| The main thread waits for workers | `wait:workers` | Wait | The main thread has no files, and a worker still has |
| A worker has no files left | `wait:ended` | Wait | A worker thread ended before the run |

The names say what is done, not how it is implemented. A change that moves work to another thread or another time keeps them, so that the profiles before and after it can be compared. A new reason to wait gets a new name.

The time of a stage is the elapsed time (wall clock time), so it includes the time in which the operating system reads the disk or runs another process. The CPU time in the third line is measured by the operating system, for all threads of the process. When it is much smaller than the work, the threads wait for the disk or for other processes.
The two are not equal in a normal run: the CPU time also has the threads of the runtime, such as the garbage collector, and a worker thread that is starting uses the CPU.

The time for a byte is the time of the stage divided by the bytes of the files that the threads read, in nanoseconds. It has the core time, not the time that a user waits. It is `-` in the text and `null` in JSON when no thread read a file, such as for the standard input.

In the text, each row ends with a bar of its percentage, so that the largest work and wait are found without comparing the numbers. `█` is work and `░` is a wait. A character is 2% in every run, so the bars of two runs can be compared. A stage of less than 1% has no bar. JSON has no bar.

##### Timeline

The timeline has a line for each thread, from the start of the process to the summary. All lines have the same length for any time of the run, and a character is what the thread did in the middle of its part of the time.
A line below them explains the characters.

##### Keywords with a guard

A keyword with a guard is shown as the keyword and its guard, such as `00 [0-9A-Za-z_-]{40,}`. The keyword is in lower case, and the set is written in the order of the characters.
The patterns of the keyword run only for the places where the guard was met. A guard whose two numbers are close drops few places, so a rule author sees a guard that is too loose here.
In a large lint, the number of the places where the keyword was found is an estimate from a part of the files, because Secretlint skips most of the places whose guard is not met without looking at each of them. The number of the places where the guard was met is always exact.
The section is not shown when no keyword with a guard was found.

##### Shared cost

Secretlint looks for the keywords of all rules in one scan of the content. The time of this scan is a phase, and it is not divided between the rules.

##### Threads

When the lint of many files takes long, worker threads read files and look for keywords, and the main thread runs the rules.
The summary then shows each thread with its time and the number of the files that it read. The section is not shown when no worker thread started.
The lint runs in the same way with and without `--profile`.
The time of opening and reading a file and of the keyword scan in the phases is only the work of the main thread. The core time has the work of all threads.
The Patterns section includes the tests of lines that the workers did, with a test of the whole content as one line test, and the Keywords with a guard section includes the places that the workers found.
The number of files in the first line of the summary is the number of the files of the run. A file that no rule runs for is not in the Files section.

##### Text of the summary

A time is in milliseconds with two decimals.
A file path under the current working directory starts with `<cwd>`.
A regular expression longer than 80 characters is cut and ends with `...`.
Terminal control sequences and control characters in file paths, rule ids, and regular expressions are removed.

#### Exceptional behavior

##### The command fails

The summary is printed to the standard output with what was recorded until the failure, and the error follows on the standard error.

### Cost of the profile

**Overview:** The profile costs almost nothing when it is off, and little when it is on.

**Input:** A run with or without `--profile`.

**Output:** None. It is a limit on the run time.

#### Applicable conditions

##### The profile is off

A run without `--profile` has almost no performance loss from this feature: the run time is the same as without the code of this feature, within the noise of measurement.
The profile is off unless `--profile` is specified, or a program enables the profiler.

##### The profile is on

The times in the summary are for explaining a normal run, so a run with `--profile` must stay close to a run without it.
A run with `--profile` can take a few percent longer than a run without it. Reading the clock for each file, each stage of a file, and each pattern has a cost, and it is accepted.

### Totals for a program

**Overview:** A program that runs Secretlint as a library gets the same totals that the summary is made from.

**Input:** The program enables the profiler, or passes `profile: true` when it creates the engine of `@secretlint/node`, and lints.

**Output:** A list of totals. A total has a type (what was measured), an id (a file path, a rule id, or the id of a pattern; none for a phase without a target), a count, the total time, the longest time of one record, and when the first record started.

#### Applicable conditions

The profiler keeps totals only, so the size of the list depends on the number of types, rules, patterns, and files, not on how many times they ran.
Disabling the profiler clears the totals.

## Data requirements

### Required data

- **Total of a type and an id:** count, total time, the longest time, and when the first record started. It is kept in memory during the process.

### Relationships

A total of a pattern has the id of its rule in its id.

### Personal information

None is collected. The summary has file paths and regular expressions of rules, and no content of a file.

## External service dependencies

None.

## Security considerations

A file name can have any character, and the summary prints file paths to a terminal. The text of the summary removes terminal control sequences and control characters, so a file name can not rewrite the output of the terminal.
The summary never has the content of a file or a matched value.

## Open questions

None.
