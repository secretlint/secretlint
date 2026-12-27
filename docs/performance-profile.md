# Read the performance profile

This guide is for people and agents who make Secretlint faster. It tells how to find what to optimize with `--profile`, and what to measure before and after a change.
The meaning of each value is in the [Requirements of the performance profile](./products/secretlint/features/performance-profile/requirements.md#core-time).

```
$ secretlint "**/*" --profile
$ secretlint "**/*" --profile --format json   # all values, for a script or an AI agent
```

## The core time tells what to optimize

A run of 1 second on 4 cores has 4 seconds of core time. The table "Core time" divides it into work and waits, and the rows add up to all of it.
The time of the run is the core time divided by the cores. So there are two ways to make the run shorter:

- **Make the work cheaper**: the rows of a stage, such as `scan for keywords`
- **Give work to a core that waits**: the rows that start with `wait:`

Look at the largest rows first: the longest bars (`█` is work, `░` is a wait). Removing a row that has 5% of the core time makes the run at most 5% shorter, if the other cores can share what is left.

| A large row | What it means | Where to look |
| --- | --- | --- |
| `scan for keywords` | Each byte is expensive, or there are many bytes | `ns/byte`: compare it with another directory and with fewer rules |
| `open files`, `read files` | Many small files, or files that are not in the file cache of the system | Run it again: the second run reads from the cache |
| `check the lines with a keyword` | Keywords are found in many lines that have no secret, or a pattern without keywords or with `\s` is tested on the whole content of many files | The Pattern table: many line tests and few matches |
| `run the rules` | Rules run for many files. They run only on the main thread | The Rule and Pattern tables |
| `other work` | Work that has no stage, such as decoding a content | `node --cpu-prof`. Add a stage if it stays large |
| `wait: no worker is started` | One core works while the others have no thread | The timeline: what the main thread does before the workers start |
| `wait: a worker is starting` | The start of a thread is expensive for this run | The number of the workers for a short run |
| `wait: a worker waits for the search of the files` | The search finds files more slowly than the workers read them | `search files`: the ignore files and the globs |
| `wait: a worker waits for the main thread` | The main thread is the limit. Making the work of the workers cheaper does not make the run shorter | `run the rules` and `other work` of the main thread in `threads` of the JSON |
| `wait: the main thread waits for workers`, `wait: a worker has no files left` | The end of the run is not balanced | Large files, and the number of the files that a thread takes at once |

`threads` of the JSON has the same stages for each thread.

## The timeline tells when a core waits

```
main      SFFFFFFFFLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLO
worker 1  ...sLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLL.
worker 2  .....sLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLL..
```

In this example, the main thread searches the files (`F`) and then lints (`L`). The workers start (`s`) during the search and lint the files that are already found. Before that, their cores wait (`.`).

## Check the CPU time

The time of a stage is the elapsed time (wall clock time), which includes waiting for the disk. The CPU time in the third line is measured by the operating system.
If the CPU time is much smaller than the sum of the work, the threads wait for the disk or for other processes, and the profile is not of the code. Run it again on a machine that does nothing else.

Also compare the time of a run with and without `--profile`. The profile may make a run a few percent slower. If the difference is larger, a measured stage does more work with the profile than without it, so do not trust the time of that stage.

## Measure before and after a change

The profile explains one run, and its times change a little in each run. Use it to choose what to change, and use hyperfine or `pnpm run compare` to decide if the change made the run faster.

An optimization can move the limit to another place, or help only one kind of input. So measure these conditions, not only the one that the change is for:

| Condition | Why | How |
| --- | --- | --- |
| Small, medium, and large repositories | A cost for each run, each file, and each byte is visible in a different one | The sets of `pnpm run compare` |
| 1, 2, and 4 cores | CI often has few cores. With 1 core there is nothing to win from a wait | `taskset -c 0`, `taskset -c 0,1` on Linux |
| About 10 times the rules | The time must not grow much faster than the rules | Add patterns to `@secretlint/secretlint-rule-pattern` in the configuration |
| Rules with short keywords | Keywords that are found in many files move the work to the main thread | Patterns that start with 3 to 6 common letters |
| Peak memory | A faster run can keep more in memory | The second line of the profile |

For each condition, compare the time, the share of the waits, and `ns/byte` of the scan. Check that the results of the lint are the same.

## Keep the profile right

When a change adds a stage, a thread, or a reason to wait, add it to the profile in the same change. Do not rename a stage because its implementation changed: the names are for comparing builds.
How to add one is in the [Design of the performance profile](./products/secretlint/features/performance-profile/design.md).
