# Secret scanning design

[日本語](design.ja.md)

## About this document

This document describes how [Secret scanning](requirements.md) of [Secretlint](../../product.md) creates a source, decides its content type, and gives it to the rules.

### Audience

People and agents who change what a rule receives, how files are read for the lint, or which rules run for a content type.

### Prerequisites

The key concepts of the Product, and the Requirements of this feature.

### Outside this document

How files are chosen, how the configuration is loaded, how declarative patterns are checked after the keywords are found, how messages are masked, and how results are shown.

## Implementation approach

A lint has two sides: the caller creates a source, and the core (`@secretlint/core`) lints it.
The caller knows where the content comes from, such as a file, STDIN, or the memory of a tool, and the core does not read anything by itself.
This split is what lets the core run in browsers, as the Product requires.

### The whole flow

"Plan creation" runs once at first, and then "Lint of a file" is repeated for each file. There are rules for each kind of secret, and only the rules that may find something in the file run.

```mermaid
sequenceDiagram
    participant Caller as caller (such as the engine)
    participant Core as @secretlint/core
    participant Rule as rules
    Caller->>Core: give the config
    Core->>Core: Plan creation
    loop Lint of a file
        Caller->>Caller: Source creation
        Caller->>Core: give the source
        Core->>Core: Keyword scan
        opt there are rules to run
            Core->>Rule: Rule execution
            Rule-->>Core: secrets that are found
        end
        Core-->>Caller: result
    end
```

| Name | What it does |
| --- | --- |
| [Plan creation](#plan-creation) | Divides the rules in the configuration by content type, and collects the keywords of the rules |
| [Source creation](#source-creation) | Reads the file, and decides if it is text or binary |
| [Keyword scan](#keyword-scan) | Looks for the keywords of the rules in text content, and narrows down the rules to run |
| [Rule execution](#rule-execution) | Checks the content with the rules that are left, and reports secrets |

Most files have no keyword, so they end at "Keyword scan" and do not go on to "Rule execution".
If the lint takes long, worker threads also do "Source creation" and "Keyword scan". They start while the files are still searched. Only the main thread does "Rule execution".

### Plan creation

The core builds a plan from the configuration once, and keeps a view of the plan for each content type.
A view has the rules whose `meta.supportedContentTypes` include the content type or `all`. For `unknown`, it has all rules.
`meta.keywords` are used only for text. A rule that runs for binary content always runs, because it checks the structure of the content or the file name, not keywords.

### Source creation

A source (`SecretLintRawSource`) has the content as a string, the file path, the file extension, and the content type.
It can also have `contentBytes`, the bytes of the content.
When the bytes are given, the core scans them for the keywords of the rules first, and reads the string only when a rule needs it, because most files have no keyword and decoding them costs more than the scan.

For files, the engine (`@secretlint/node`) uses `@secretlint/source-creator`.
It reads each file into one buffer that is shared by all files, decides the content type, and returns a source whose `content` decodes the buffer as UTF-8 when it is read first.
The buffer has a file only until the next file is read, so the engine lints one file at a time and waits for the result before it reads the next file.
`lintSource()` waits for the rules that return a promise before it returns, so the bytes stay valid for the whole lint of the file.

The content type of a file comes from its first 8000 bytes: a file is `binary` only if these bytes have a NUL byte, are not valid UTF-8, and have a control character that text does not have. Any other file is `text`.
Each condition alone can be true for text, so a file is `binary` only when all of them agree.

The content type is decided in this order.

```mermaid
sequenceDiagram
    participant Engine as Engine
    participant Creator as source-creator
    participant File as File
    Engine->>Creator: Create a source
    Creator->>File: Read
    File-->>Creator: Bytes
    Creator->>Creator: Look at the first 2 bytes
    alt The bytes start with the byte order mark of UTF-16
        Creator->>Creator: Search the first 8000 bytes for a NUL character of 2 bytes
        alt There is a NUL character
            Creator-->>Engine: binary
        else There is no NUL character
            Creator->>Creator: Convert the bytes to UTF-8
            Creator-->>Engine: text
        end
    else There is no byte order mark of UTF-16
        Creator->>Creator: Search the first 8000 bytes for a NUL byte
        opt There is a NUL byte
            Creator->>Creator: Check that the bytes are valid UTF-8
            opt The bytes are not valid UTF-8
                Creator->>Creator: Search for a control character that text does not have
            end
        end
        alt All three conditions are true
            Creator-->>Engine: binary
        else Otherwise
            Creator-->>Engine: text
        end
    end
```

The control characters are the bytes that both the `file` command and the MIME Sniffing Standard treat as not text. A byte on which the two differ does not make a file `binary`.

| Bytes | [`file` command](https://github.com/file/file/blob/master/src/encoding.c) | [MIME Sniffing Standard](https://mimesniff.spec.whatwg.org/#binary-data-byte) | Counts for `binary` |
| --- | --- | --- | --- |
| 0x01-0x06 | Not text | Not text | Yes |
| 0x07 (BEL), 0x08 (BS), 0x0B (VT), 0x0E (SO), 0x0F (SI), 0x1A (SUB) | Text | Not text | No |
| 0x09 (TAB), 0x0A (LF), 0x0C (FF), 0x0D (CR), 0x1B (ESC) | Text | Text | No |
| 0x10-0x19 | Not text | Not text | Yes |
| 0x1C-0x1F | Not text | Not text | Yes |
| 0x7F (DEL) | Not text | Text | No |

The NUL byte (0x00) is checked separately, as the first condition.
If the end of the 8000 bytes divides a character, the part of that character is not checked.
Most text files have no NUL byte, so the other two checks do not run for them.
The check reads a fixed number of bytes, so its cost does not grow with the file, and it needs no list of file extensions.
The file name is not used. The extension is only a name, so it can not tell whether the content can be read as text.
A file that starts with the byte order mark of UTF-16 (`FF FE` or `FE FF`) is checked in the same number of bytes, but for a NUL character of 2 bytes at the place of a character. A file in UTF-32 little endian starts with `FF FE 00 00`, so it has a NUL character right after the mark and stays `binary` without a check of its own.
A file is not required to be valid UTF-8 to be `text`. A source file in an encoding such as Shift_JIS can have a token in ASCII, and the rules for text find it.

A text file in UTF-16 is converted to UTF-8 right after it is read, with its byte order mark, and the rest of the lint gets only the converted bytes.
So the keyword scan, the check of the lines, and the rules have one encoding for text, and a file that is not in UTF-16 only costs a look at its first 2 bytes.
The file is converted in parts, because a large file can be longer than the longest string of the runtime.
The number of UTF-16 code units of the content stays the same as in the file: a lone surrogate becomes U+FFFD, which is also one code unit. So the range of a message points to the same place in the original file.

The `mask-result` formatter needs the content of every file, so for it the engine reads each file into its own buffer with `createRawSource()` and passes that source to the core, with its bytes.
When the reader throws an error of the file system, the engine does not lint the file and creates its result by itself: the content type `unknown` and one message of the rule id `secretlint`, the message ID `UNREADABLE_FILE`, and the severity `error`, in the same form as the messages about the configuration file. The message has the code of the error, such as `EACCES`.
Node.js gives a file name as a string and replaces the bytes that are not valid UTF-8 with U+FFFD, so opening such a file fails with `ENOENT`. For this code and a path with U+FFFD, the message also says that the name may not be valid UTF-8.
Other errors, and any error with `mask-result`, stop the lint.
For STDIN, the engine passes the string with the content type `text`.
A program that calls `lintSource()` directly, such as a tool in a browser, creates the source itself.

### Keyword scan

"Keyword scan" looks for the keywords of the rules in text content, and narrows down the rules to run.
It goes through "Scan of the bytes", "Check of the lines", and "Scan of the string" in this order, and ends as soon as there is no rule to run.

```mermaid
sequenceDiagram
    participant Core as @secretlint/core
    participant Matcher as keyword matcher
    Core->>Matcher: Scan of the bytes
    Matcher-->>Core: keywords that are found, and their places
    opt a keyword is found
        Core->>Core: Check of the lines<br>(drop the rules whose format does not match)
        opt a rule is left
            Core->>Core: decode to a string
            Core->>Matcher: Scan of the string
            Matcher-->>Core: places in the string
        end
    end
```

1. **Scan of the bytes**: looks for the keywords in the bytes of the file. The bytes are not decoded to a string.
2. **Check of the lines**: checks if the lines that have a keyword match the format that a rule looks for, and drops the rules that do not match. A secret over several lines, such as a private key, is not dropped here.
3. **Scan of the string**: looks for the places again in the string, because a character such as `あ` makes the places in the bytes and in the string different.

The core collects the keywords of the rules and patterns in the view for text, and builds one keyword matcher for them. The matcher is cached by its keywords.
The matcher uses an Aho-Corasick automaton, which can find all keywords by reading the content once from the start. For bytes, the matcher first narrows down the places that the automaton reads.
A keyword can have any character. Keywords always match without the case of ASCII letters: the matcher lower-cases the keywords and the ASCII letters of the content. A rule has no way to state a case-sensitive keyword.
Any other character matches only itself. For example, `é` does not match `É`, and the Kelvin sign (U+212A) does not match `k`.

The automaton is made from the UTF-8 bytes of the keywords. `鍵` is the 3 bytes `E9 8D B5`, and the automaton reads it as it reads 3 ASCII characters. Where "Scan of the bytes" says "character", a character that is not ASCII counts as its bytes.
When it reads a string, it reads each character that is not ASCII as its UTF-8 bytes, so scanning the bytes finds the same keywords as scanning the decoded string.
U+FFFD and a lone surrogate can not be in a keyword, because only they can be in the string without being in the bytes: a byte that is not UTF-8 is decoded to U+FFFD.

When the source has bytes, the core scans the bytes, from after the byte order mark. When it has none, such as STDIN, the core does only "Scan of the string".
If no keyword is found and no rule or pattern runs without keywords, the result has no messages, and the content is never decoded.
If a keyword is found, the core checks the lines that have a keyword on the bytes, and decodes the content only when a pattern or a rule runs.
A pattern without keywords runs on the whole string, so the core does not need to look for the keywords again.

In a sequential scan, the automaton does one table lookup for each byte, whatever the keywords are.
The tables of the n-gram filter are also made only from the keywords and guards of the enabled rules, and not from what contents are usually like, such as which characters are common. This is why it meets "Any content" of the Requirements.

With more keywords, the n-gram filter scan has more places left to read, and slowly takes longer. When it is not faster than a sequential scan any more, the matcher changes to the sequential scan.
So the time gets close to the time of a sequential scan and stays there, however many keywords are added. This is why it meets "The number of keywords" of the Requirements.

#### Scan of the bytes

To look for the keywords in the bytes of a file, the matcher uses one of two methods: the "n-gram filter scan" or the "sequential scan".

| Method | How it reads | When it is used |
| --- | --- | --- |
| [N-gram filter scan](#n-gram-filter-scan) | Narrows down the places that may have a keyword by sequences of n characters (n-grams), and reads only what is left | The default |
| [Sequential scan](#sequential-scan) | Reads everything from the start, one character at a time | When narrowing down does not pay off |

Both find the same keywords. Only the speed differs, so the matcher chooses the faster one while it reads.

```mermaid
flowchart TD
    bytes["Bytes of a file"] --> choice{"Choice of the method"}
    choice --> filter["N-gram filter scan"]
    choice --> order["Sequential scan"]
    filter --> hits["Keywords that are found"]
    order --> hits
```

##### Choice of the method

The default is the n-gram filter scan. The matcher divides the content into "blocks" of 4 characters, and counts the blocks that are left after the filter. If there are too many, it changes to the sequential scan.

```mermaid
flowchart TD
    first{"Is it a case for<br>a sequential scan<br>from the start?"} -->|"yes"| order["Read with the<br>sequential scan"]
    first -->|"no"| filter["Start with the<br>n-gram filter scan"]
    filter --> count{"Are more blocks left<br>than the limit?"}
    count -->|"yes"| order
    count -->|"no"| rest["Read to the end with the<br>n-gram filter scan"]
```

| Where many blocks are left | Limit | What the sequential scan reads |
| --- | --- | --- |
| A part of a file, such as a list of keywords | More than one in 4 blocks, in 16 KiB | The rest of the file |
| Most files, such as when there are many common keywords | More than one in 8 blocks, in 1 MiB of files | The next 32 MiB. Then the matcher tries the n-gram filter scan again |

The number of keywords does not decide it, because a few keywords can also leave many blocks if they are common.
The matcher tries again because the next directory can have other files.

In these cases the matcher does not try the n-gram filter scan, and uses the sequential scan from the start.

| Case | Reason |
| --- | --- |
| Until the thread has read 8 MiB in total. If another thread has already created the tables of the n-gram filter, the thread uses them at once | For a small lint, creating the tables of the n-gram filter takes longer than what they save |
| The bytes do not start at a multiple of 4 bytes in memory | 4 characters can not be read at once |
| The CPU is big-endian | The characters are in the opposite order when 4 characters are read at once |

##### N-gram filter scan

The automaton reads only the places that have the same 4 characters as the first 4 characters of a keyword. Such a place is called a "head match".

For example, the first 4 characters of the keyword `github_pat_` are `gith`.

| Content of the file | Is `gith` there? | What happens |
| --- | --- | --- |
| `const a = 1` | No | It is skipped |
| `github.com` | Yes | The rest is read, and it is not a keyword |
| `github_pat_11AB` | Yes | The rest is read, and the keyword is found |

This is how `see github.com for docs.` is read. Only the parts with a thick border are read, and the parts with a dashed border are skipped.

```mermaid
block-beta
    columns 6
    b1["see "] b2["<b>gith</b>"] b3["<b>ub.c</b>"] b4["om f"] b5["or d"] b6["ocs."]
    r1["skip"] r2["<b>read</b><br>(head match)"] r3["<b>read on</b><br>(not a keyword)"] r4["skip"] r5["skip"] r6["skip"]
    classDef read stroke:#f47230,stroke-width:4px
    classDef skip stroke-dasharray:4 4
    class b2,b3,r2,r3 read
    class b1,b4,b5,b6,r1,r4,r5,r6 skip
```

With more keywords, there are more kinds of first 4 characters. Then there are more head matches that have nothing to do with a keyword, such as `github.com`, and fewer places can be skipped.

To find the head matches, the matcher does not compare the content with each keyword. It creates tables from the keywords in advance, and looks them up with the sequences of 2 characters (2-grams) and 4 characters (4-grams) of the content. There are three steps.

1. **Narrowing down with 2-grams**: divides the next 8 characters into pairs, looks up the tables with them, and skips the places without a head match.
2. **Check with 4-grams**: looks up a table with the 4 characters of what is left, to check if a head match is really there.
3. **Matching of the rest**: reads on from the head match, to check if it matches to the end of a keyword.

Steps 1 and 2 may keep a place without a head match, but they never skip a place that has a keyword. So nothing is missed.

###### Narrowing down with 2-grams

The matcher decides for each block if it is kept or skipped. It reads 4 characters at once, and looks up the tables with 2 characters each. This is how the keyword `ghp_` is looked for in `token=ghp_abcd12`.

| Block | `toke` | `n=gh` | `p_ab` | `cd12` |
| --- | --- | --- | --- | --- |
| Does `ghp_` start in this block? | No | It can start at character 3 | No | No |
| What happens | Skipped | Kept | Skipped | Skipped |

`ghp_` can start at any of the 4 characters of a block. So for each of the 4 ways to start, the matcher works out in advance which character is at which position. `?` is any character.

| Where `ghp_` starts | Characters 1 and 2 of the block | Characters 3 and 4 | Characters 1 and 2 of the next block | Characters 3 and 4 |
| --- | --- | --- | --- | --- |
| Character 1 | `gh` | `p_` | `??` | `??` |
| Character 2 | `?g` | `hp` | `_?` | `??` |
| Character 3 | `??` | `gh` | `p_` | `??` |
| Character 4 | `??` | `?g` | `hp` | `_?` |

`n=gh` and the next `p_ab` match the row "Character 3", so the block is kept. `toke` and the next `n=gh` match no row, so the block is skipped.

There are many keywords, so comparing the rows one by one is slow. Instead, tables of 2-grams tell if "these 2 characters can be at this position". The matcher looks them up for the 4 positions, and keeps the block if the answer is yes for all of them.

If one table had all keywords, the characters of different keywords would mix, and too many blocks would be kept. So the rows are divided into 16 "groups", and the answer is recorded for each group. One calculation checks the 16 groups at the same time. The rows are assigned in a way that adds as few matching combinations of characters to a group as possible.

There are two reasons why this is fast.

- **It does not wait for the result before.** A lookup needs only the characters that were read. A CPU can look up the tables for the next blocks at the same time.
- **It does not branch on the result.** With a branch such as "record the block if it is kept", a CPU often guesses the next work wrong and has to redo it. So the matcher always writes the number of the block, and the next number overwrites it if the block is not kept.

If a keyword has a [guard](#keywords-with-a-guard), a `?` after the keyword is only a character of the guard. The upper and lower case of a letter are the same character. Some symbols, such as `-` and a carriage return, also become the same character, which only keeps more blocks.

Dividing strings into groups, narrowing down with tables, and then checking is the same idea as FDR of Hyperscan, a library for string matching ([paper](https://usenix.org/system/files/nsdi19-wang-xiang.pdf)). FDR uses SIMD instructions, while this uses only integer calculations of JavaScript.

###### Check with 4-grams

From each of the characters 1 to 4 of a kept block, the matcher takes 4 characters and checks if they are in a table of "the first 4 characters of the keywords".

In "Narrowing down with 2-grams", the characters of different keywords in one group can mix, and a block without a head match can be kept. Most of these are dropped here.

A keyword that is shorter than 4 characters is in the table with all characters that can follow it. When there are many short keywords and too many of these combinations, creating the table would take long, so this check is skipped.

###### Matching of the rest

For each block with a head match, the automaton reads from the start of the block.

1. For each character, update the "match state": how many characters of which keyword match so far.
2. If a keyword matches to its end, record it together with its place.
3. When no keyword that starts in this block can match any more, go to the next block.

The same place can be read twice when head matches are close to each other. A place that is already recorded is not recorded again.

##### Sequential scan

The automaton reads everything from the start, one character at a time. For each character it updates the match state, and if a keyword matches to its end, it records the keyword together with its place.
A lookup needs the result of the one before (the match state), so there is a wait at every character. In return, the time barely depends on the number of keywords or on the content.
"Scan of the string" also reads this way.

#### Keywords with a guard

A guarded keyword is a keyword and a guard. The guard is a set of ASCII characters and a least count `n`, and it is met at a place if the `n` characters after the keyword are all in the set.
The Design of [Rules and rule presets](../rules-and-presets/requirements.md) describes how a pattern declares a guarded keyword and how the core reads it. This section describes the scan.

##### An entry of the matcher

The matcher is built from entries. An entry is a keyword and a guard or no guard.
Two patterns that declare the same keyword with different guards are two entries that end at the same state of the automaton, and a pattern that declares the keyword without a guard is a third one.
`found` of the hits has one flag for each entry, so a pattern is selected only by its own entry.
The automaton itself does not change: it is built from the keywords, and a guard adds no state.

##### The check is in the scan loop

When the automaton reaches a state that completes a keyword, and an entry of that state has a guard, the matcher checks these entries at once, before it records the place.

- If no entry of the state is left, nothing is recorded, and the loop goes on with the next character. This is the case that the guard is for: a keyword such as `00` has millions of places in a large repository, and each of them costs one check and no memory.
- If some entries are left, the place is recorded with an id for the entries that are left.
- A state that has an entry without a guard is always recorded, as before.

The keyword is found without the case of ASCII letters, and the guard is checked as written: the set `[A-Z0-9]` is not met by `a`. So a guard is also how a rule keeps its pattern from a common word in another case, such as `asia` for the prefix `ASIA` of an AWS access key ID.

The check of a guard reads the next `n` characters of the input and looks each one up in a table of 128 flags. It fails at the first character that is not in the set, at a character that is not ASCII, and at the end of the input.
It does not change the state of the automaton, and the scan goes on from the same place, so keywords that overlap are all found.
The check never goes back, and `n` is at most 255, so the scan reads each character a limited number of times, whatever the content is. This is how it meets "A cost with a limit" and "Any content" of the Requirements.

##### Bytes and strings

The set of a guard has only ASCII characters. A character of the set is one byte in UTF-8 and one code unit in a string, and a character that is not ASCII never meets a guard.
So the scan of the bytes and the scan of the decoded string meet a guard at the same places, as they find the same keywords.

##### After the scan

A place whose guard is not met is not in the hits, so the steps after the scan need no change.
A line is checked with the regular expression of a pattern only if it has a recorded place of that pattern, and `found`, `lineMatched`, and `runsRules` mean the same as before.
`lintSource()`, the check of the lines, and the engine do not know about guards.

##### On worker threads

`KeywordScanPlan` gets `guards`: for each keyword of the plan, `undefined` or the set as a string of its characters and the least count. It is plain data, and the id of the plan has it.
A worker builds the same matcher from the plan and the [shared tables](#share-the-tables-of-the-scan), so it checks the guards in its own scan loop and loads no rule.

##### Why the check is in the loop

The scan of a large repository was measured with ten short keywords of real services added to the keywords of the recommended preset.
Without guards, the scan took about 4 times longer than with the keywords of the preset alone, because the scan recorded tens of millions of places and the lines of these places were checked.
With the guards checked after the scan, over the recorded places, it took about half of that. With the guards checked in the loop, it took about a third of that, close to the time without the ten keywords.
The files that the rules ran for were the same in all three.
With the keywords of the recommended preset alone, a guard changed nothing that could be measured, because these keywords are long and rare. The guard is for the keywords that are added later.

##### A keyword that is shared without a guard

If one entry of a state has no guard, every place of the keyword is recorded. This is the case when another pattern declares the same keyword without a guard, or declares a keyword without a guard that is the end of the guarded keyword.
The results are right, and the pattern with the guard still does not run where its guard is not met, but the scan pays for the places.
The profile shows the count of each guarded keyword, so a rule author sees it.

##### The profile

A matcher that counts for the profile counts, for each entry with a guard, the places where the keyword was found and the places where the guard was met.
Without the profile it does not count, so the loop has no cost for it.
A place whose guard is not met is dropped with the tables, before anything could count it. Counting all of them would need another way to read, and the profile would then show a scan that a user does not get.
So the places where the guard was met are counted exactly, and the places where it was not met are counted in one of 32 files, which is read in order, and multiplied by 32. The number is exact until the thread starts to use the n-gram filter. The count is to find a guard that drops few places, so an estimate is enough.
`setGuardCounting()` of the matcher starts and stops the counting, and `takeGuardCounts()` returns the counts since the last call. Before each scan, the core sets the counting to the state of the profiler, so a matcher that was created without the profiler counts after the profiler is enabled, and the places of a lint without the profiler are never added. After each scan with the profiler, the core records the counts as `@core>keyword-guard` and `@core>keyword-guard-met`. `createKeywordScanner(plan, { profile: true })` creates one for a worker, and `scanner.takeGuardCounts()` returns the counts with the keyword and the guard as text.
The text is written from the characters of the set, in the syntax of `after`, such as `00 [0-9A-Za-z_-]{40,}`.

#### Looking for keywords on several threads

Node.js runs JavaScript on one thread, so the engine lints files one after another.
A profile of a large repository shows where that one thread spends its time: most of it in the keyword scan, and then in reading files. The rules take little, because they run only for the sources that the keywords select.
So the step to run on several threads is the one that narrows down the sources: read a file and scan it for keywords.

The scan can be made parallel in several ways, and the choice follows from two costs: distribution and start-up.

- A native program or a native add-on needs a build for each platform and a way to ship it. WebAssembly has no platform builds, but it has its own ways to load in Node.js, browsers, and the single-executable binary, and its threads are still started by the host. Per thread, a native scan was also about as fast as the JavaScript scan in the measurements, so only the threads gave a gain.
- Worker threads of Node.js need nothing to ship. Their cost is the start-up: a worker loads its code before it works.

So the scan runs on worker threads, and the design keeps the start-up of a worker small and constant.
A worker that runs `lintSource()` has to load the configuration and every rule, and custom rules can be of any size. Its start-up grows with the rules and it is not constant.
The keyword scan needs no rule: it needs only the keywords, which are strings. Testing the patterns needs only their regular expressions, which a worker can create from their source and flags. So a worker loads only the keyword matcher and the code of the core that tests the patterns, and it gets the keywords and the regular expressions as data. This code does not grow when rules are added.
The rules stay on the main thread, are loaded once, and run for one file at a time as before.

##### The scan as a step of its own

The core has an entry `@secretlint/core/keyword-scan` for the first step of the lint alone.
It imports only the keyword matcher: no rule, no configuration, and no Node.js module.
`getKeywordScanPlan({ config })` of the core returns what to scan for as plain data: the keywords, `requiresKeyword`, `alwaysRunsRules`, `ruleCheck`, and an id of the keywords and `ruleCheck`.
`requiresKeyword` is true when no rule or pattern runs without keywords. Then a source without a keyword has no messages.
`alwaysRunsRules` is true when a rule may run whatever the scan finds: a rule without patterns and keywords, or a pattern that reports a file by its path. When it is false, a source whose scan has `runsRules: false` has no messages, also if a pattern without keywords is enabled.
`ruleCheck` is what tells if a rule runs for a source. The scan decides it for each kind of pattern and rule:

| What is enabled | What `ruleCheck` has | When a rule runs |
| --- | --- | --- |
| A "line" scope pattern | The regular expression and the keywords | It matches a line that has its keyword |
| A "file" scope pattern, such as `/password\s*=/`, whose match can go over a line | The regular expression and the keywords | The content has its keyword, and it matches the content |
| A pattern without keywords, such as `/[0-9]{41}/` | The regular expression | It matches the content |
| A rule without patterns that has keywords | The keywords | The content has its keyword |

A regular expression is its source and its flags, and the keywords are their indexes. The table is the same for a pattern of a built-in rule and for a pattern that a user writes.
`createKeywordScanner(plan).scan(bytes)` returns the id of the plan, which keywords are in the bytes, `lineMatched`, and `runsRules`.
The scanner decodes each line that has a keyword of a pattern and tests it with the regular expression of the pattern, and `lineMatched` is true if one matches. It is the same check as the one in `lintSource()`: both call one function of the core.
The scanner decodes the whole content only if a pattern has to be tested on it, and it stops at the first pattern that matches. A match only tells that a rule runs: the main thread runs the patterns again to create the messages. Few files match, so running a pattern twice on them costs little.
`runsRules` is true if a row of the table is true.
`lintSource()` accepts this result as `keywordScanResult`, and uses it in place of its own scan of the bytes and its own check of the lines if the id is the id of its own plan for the content type of the source.
The result does not have the positions of the keywords. A position has a number of the matcher, and a matcher can add numbers while it scans, so the numbers can differ between the matchers of two threads. So the scanner always checks the lines by itself, with the matcher that found the positions, and the result has only what means the same on every thread.

The scanner can also scan a source in parts, so that the caller does not need the whole source in memory.
Each part ends after a line feed, and the caller passes where the part starts in the source as `offset`, because only the part at the offset 0 can start with a byte order mark.
A keyword, its guard, and the line that a pattern is tested on are then always inside one part, so no rule runs for the source if `runsRules` is false for every part.
If a keyword or the characters of a guard include a line feed, a keyword with its guard can go over the end of a part. So the scanner has `partOverlap`: the length of the longest such keyword with its guard, without its last byte. The caller also scans this number of bytes before and after the end of each part together, so every keyword is whole in one scan. The line of a keyword can be cut there, so the caller scans the whole source if these few bytes have any keyword. `partOverlap` is 0 if nothing includes a line feed. So a line feed in a keyword of one rule does not make the caller read every large source as a whole.

A match of a pattern that runs on the whole content can go over the end of a part, and `^` and `$` mean something else in a part. So the scanner tests such a pattern only if the caller tells with `isWhole: true` that the bytes are the whole source.
Without it, `runsRules` is true if the part has a keyword of such a pattern. The caller then reads the whole source and scans it with `isWhole: true`. The default is the one that never misses a match.
With a pattern without keywords, every part would give this answer, so `scansInParts` is false.

The core does not start workers by itself. A worker needs the URL of a script file, and sharing memory between threads in a browser needs cross-origin isolation, so only the caller knows how to start one. The Node.js engine does it for files, and a tool in a browser can do the same with Web Workers.

##### Reading and scanning the files

The engine (`@secretlint/node`) lints files in one pass. The main thread and the workers claim files from one list, read them in the same way, and only the main thread runs the rules.

**Claim.** A thread claims the next 32 files with `Atomics.add`. Because the threads claim from one list, a thread that starts late or fails only handles fewer files, and no file is given to a thread ahead of time.
The threads share three things in `SharedArrayBuffer`s, so that a worker does not have its own copy of the list:

- The index of the next file, and one byte of state for each file.
- The number of the files that are in the list, and whether the list is complete.
- The paths of the files as UTF-8. A path that UTF-8 can not have, such as a path of Windows with a lone surrogate, is shared as an empty path, and the main thread lints that file.

**The list grows while the files are searched.** The caller gives the files as an iterable, and it can find them while it is iterated. The main thread adds the found files to the list 128 at a time, and the workers claim them at once. So the other cores have work while the main thread still searches.

```mermaid
sequenceDiagram
    participant Search as search for files
    participant Main as main thread
    participant List as shared list
    participant Worker as worker threads
    loop until all files are found
        Main->>Search: next 128 files
        Search-->>Main: paths
        Main->>List: add the paths
        Worker->>List: claim 32 files
        Worker->>Worker: Source creation, Keyword scan
    end
    Main->>List: the list is complete
    Main->>Main: lint the files that the workers handed
```

A worker that claims files that are not found yet sleeps with `Atomics.wait` until they are added or the list is complete.
The main thread does not lint during the search. The search needs only the main thread, and the workers wait for its files, so it goes first. A worker that has handed many bytes in the meantime waits, as written below.
The memory of the list is reserved for the largest size and gets longer as paths are added, so only the used part takes memory. If the list is full, the main thread lints the rest of the files by itself.
If the search fails, the lint fails with the error of the search, and nothing is shown for the files that were already read.

**Read.** The main thread and the workers read a claimed file with the same function. It detects the content type from the bytes as the source creator does, and it keeps the memory of a thread small whatever the size of the file is.

| File | What is read |
| --- | --- |
| Up to 512KB | The whole file, into a buffer that the thread reuses |
| Larger, and text | Parts of 512KB, which are scanned for the keywords one by one. A part ends after its last line feed, and the rest is moved to the start of the next part. If `partOverlap` is not 0, the last bytes of the part are moved too, and scanned together with the first bytes of the next part |
| Larger, and text in UTF-16 | The whole file, into memory that is not kept. The scan in parts reads UTF-8, and a large file in UTF-16 is rare |
| Larger, and binary | The first part, which tells that the file is binary |

A large text file is read again as a whole, into memory that is not kept, only if a rule runs for one of its parts or if a line is too long for a part. This is rare, so the second read costs little.
If a rule runs for every file, or if a pattern has no keywords, a large text file is not scanned in parts, because the whole content is needed.

**Lint.** What happens next depends on the file.

- **No rule runs for it.** The file is text, the scan returns `runsRules: false`, and the plan has `alwaysRunsRules: false`. The file gets a result without messages. A worker only writes the state "no messages".
- **It is binary.** The main thread lints it with a source that reads the file when a rule reads its content. Most rules for binary files check only the file name, so most binary files are not read again. A worker only writes the state "binary", and the main thread lints the file after the workers end.
- **It is text, and a rule may run for it.** The main thread lints it with `lintSource()`, and gives the result of the scan as `keywordScanResult`. A worker hands the file to the main thread: it copies the bytes into the memory of a batch, and moves the batch to the main thread with the results of the scan after the 32 files, or before the batch gets larger than 1MB. A file larger than 1MB is a batch by itself. The memory is moved, not copied, and it is created only when there is a file to hand, because most claims have none. The main thread uses the result of the worker, so it does not detect the content type or check the lines again.

The patterns are tested in the worker because a keyword selects many more files than a pattern matches, and a line can be very long. If the main thread tested them, it would get every file that has a keyword, and it would be the limit.
A pattern that a user writes for the rule `@secretlint/secretlint-rule-pattern` is tested in the same way. It is tested only on the lines that have a keyword if its keywords come from the regular expression and no match can go over a line. If the user writes `keywords`, they can be on another line than the match, so it is tested on the whole content of a file that has a keyword.

The main thread does not read a text file that a worker read. This matters where reading is the main cost: on some machines, reading the files takes more than half of the time of the lint.

A rule without patterns and keywords runs for every file, and a pattern that reports a file by its path may. Then `alwaysRunsRules` is true, and the workers hand every text file. The reads, the scans, and the tests of the patterns are still done by the workers, and the main thread runs the rules. In this case the main thread is the limit, because the rules run only there.

Between its own claims, the main thread lets the messages of the workers arrive and lints the handed files first, because they hold memory.
It claims files only when no handed file is left. If it claimed files while the workers wait for it, it would read them and look for keywords by itself, although it is the slowest part.
A worker waits before it claims files, and after it hands a batch in the middle of a claim, while the main thread has more than 32MB of handed bytes to lint. So the memory has a limit when the main thread is slower than the workers, as with a rule that runs for every file.
The limit works only if a batch is small and its memory is freed soon. Without a limit of the batch, 32 large files in a row would be one batch that is much larger than the limit. The main thread frees the memory of a batch when it has linted the batch, because the garbage collector can free it much later, while the workers hand more. Both threads count the size of the memory that is moved, not the size of the files in it, so the count returns to zero.

##### Share the tables of the scan

The tables of the automaton and of the n-gram filter grow with the keywords. If each thread creates its own, both the memory and the time to create them are needed once for each thread.
The tables depend only on the keywords and the guards, and they do not change after they are created. So all threads read one copy of the tables in `SharedArrayBuffer`s.

- **The tables of the automaton** are created by the main thread when it creates the plan. A worker gets them when it starts.
- **The tables of the n-gram filter** are created by the first thread that has read 8 MiB. `Atomics.compareExchange` lets only one thread create them, and `Atomics.store` tells the others that they are complete. Until then the other threads use the sequential scan. If the thread that creates them fails, the others only continue the sequential scan, so the result is the same.

Each thread has its own state of the scan, and its own buffer for the places that it finds.
Where `SharedArrayBuffer` does not exist, such as on a web page without cross-origin isolation, the tables are in normal buffers.

##### The number of threads

The Requirements only say that a worker is not started when it gives no gain. How the work is divided is decided here from experiments, and the numbers below are the result of the measurements so far. They can change when the measurements change.

Workers start at two times.

| When | How many |
| --- | --- |
| While the files are searched | One at a time: the first after 10ms of the search, the second after 20ms, and so on. The next one starts only after the last one has started to claim files |
| Once after the search | As many as the rest of the files need |

All together there are at most `os.availableParallelism() - 1` workers.

During the search, nobody knows how many files there are. But the lint of files takes several times longer than finding them, so a search that has taken long already has enough work for a worker. A short search ends before the first worker starts, so a short lint runs in the same way as without workers.
The start of a worker also takes time from the main thread, and how much depends on the runtime: it is short in the single-executable binary, and many times longer in Node.js. Waiting until the last one has started follows this cost without measuring it.

After the search, the main thread lints alone or with the workers that run. After a warm-up of 20ms, it measures how many files all threads lint in the next 20ms, and estimates the time that one thread would take for the rest of the files.
The lint needs `floor(rest time / 100ms)` workers, and the ones that are missing start. 100ms is about the start-up of a worker, so each worker has work for longer than its start-up.
The warm-up is not used for the estimate, because the lint is several times slower until the runtime has optimized it.
This step also matters when the search is short but the files are large, or when there are many rules.
Both decisions use time, not the number of files, so they follow the size of the files and the speed of the disk.

##### Keeping the results the same

- Messages are created only by the rules on the main thread. If a pattern with keywords may match, the core looks for the keywords again in the JavaScript string, as before.
- The bytes that the rules see are the bytes that were scanned: the worker hands the same bytes that it scanned, so a file that changes during the lint can not make the result of the scan and the content differ.
- The result of the scan is used only for a text file, because the plan is for the text content type. A binary file is linted without a result. The worker detects the content type with the same function and the same bytes as the source creator.
- The check of the lines is one function of the core for the worker and for `lintSource()`. The worker creates the regular expressions from the source and the flags of the ones that the main thread uses, so both test a line in the same way.
- A pattern that runs on the whole content is tested on the string that the rule would get: all bytes of the source without the byte order mark, decoded in the same way. If the content is too long for a string of the runtime, `runsRules` is true and `lintSource()` decides. It does not decode the content for a pattern that is only for other file paths.
- `lintSource()` ignores a result with the id of another plan. The id has the keywords and the patterns, so a result for other patterns of the same keywords is not used.
- A file that a worker could not read, or that a failed worker claimed and did not hand, stays without a result. The main thread lints these files by itself at the end, so a file that can not be read has the same result.
- The results are stored by the index of the file, so the order of the results is the order of the files.
- The order in which the rules see the files is not the order of the files: the main thread lints a handed file when it arrives. A rule gets one source at a time and the core gives it nothing of another source, so a result does not depend on this order. A rule that keeps its own state between files is not supported.
- The engine stops all workers and waits for them when the lint ends, also when it fails. A worker that waits for the main thread would keep the process alive.
- Workers are not used with the `mask-result` formatter, which reads every file as a string.
- The profiler does not change the path: with `--profile` the files are linted in the same way, so the profile shows the run that a user gets. Each worker measures its own time and files, and the engine adds them to the profiler as `@node>keyword-scan-thread`. With `--profile` a worker also measures its tests of lines for each pattern, and the engine adds them to `@core>pattern-line-test`.

##### The single-executable binary

The engine starts a worker from the file `keyword-scan-worker.js` next to its own file.
The single-executable binary is one bundle built with Bun, so it has no such file by default. The build gives the worker as a second entry with the same name, and Bun puts it next to the main entry inside the binary.
The test of the binary checks that a worker starts in it.
A bundle of another tool that does not have the file still works: the worker fails to start, and the files are linted without it.

The measurements of each version are in the pull request of the change, not here, because they depend on the machine and get old.

### Rule execution

A rule receives a source code object (`SecretLintSourceCode`).
It has `content`, `hasBOM`, `filePath`, `physicalFilePath`, `ext`, `contentType`, and the conversions between locations and indexes.
`content` is the decoded string without the byte order mark, and it is decoded only when a rule reads it.
`physicalFilePath` is `undefined` when the caller sets `noPhysicFilePath`.
`contentBytes` is the bytes that the caller gave as `source.contentBytes`, or `undefined` when the caller gave none.

The bytes are given to rules because a rule that checks binary content needs the original bytes, and `content` of a binary file has lost them in the decoding.
Before this, such a rule had to read the file again with `node:fs`, which does not work in browsers and makes the same rule give different results by environment.
With the bytes on the source code object, a rule depends only on what the caller gives, which is how the core already treats the content.

The core reads `source.contentBytes` once at the start of `lintSource()`, and uses the same value for the keyword scan and for the source code object. If there are no keywords to look for, as for binary content, it leaves the bytes to the rules: they are read from the source when a rule reads them.
The bytes of the shared buffer of source-creator stay valid until `lintSource()` returns, because the engine waits for the result before it reads the next file and `lintSource()` waits for the rules that return a promise.
So a rule can read `contentBytes` at any time during its handler, including after an `await`.
A rule that keeps the bytes after the lint copies them, because the buffer is reused for the next file. The rules that Secretlint provides do not keep them.

`source.contentBytes` keeps its meaning for text: the UTF-8 encoding of `content`, with an optional byte order mark at the start.
For binary, it is the bytes of the file, and `content` is those bytes decoded as UTF-8. source-creator already does this, so the documentation of the type is changed to say it.

### Rules that check binary content

A rule that checks binary content lists `binary` in `meta.supportedContentTypes`, and also `text` when it checks text files too. Listing the types, instead of `all`, states in the declaration which content the rule checks.
Keywords are not used for binary content, so the rule runs for every binary file. It decides from `filePath` or `ext` whether the file is one it checks, and returns quickly for other files.

The rule reads the bytes from `contentBytes` of the source code object, not from `content` and not from a file.
When `contentBytes` is `undefined`, the rule skips only the checks that need the bytes and reports nothing for them. Checks of text that use `content`, such as a JSON key file, run as before. It does not fall back to reading the file, because the command always gives the bytes, and reading the file would ignore `noPhysicFilePath` and make the result depend on the environment.

The rule does not import a Node.js module statically, because a preset imports its rules statically and one such import stops the preset from loading in a browser. A file name for a message is taken from `filePath` with a small helper instead of `node:path`.
An API that is faster in Node.js but has a standard alternative, such as `node:crypto` for Web Crypto, is imported dynamically and falls back to the standard API when the import fails.
With these conditions, the rule gives the same result in Node.js, in browsers, and in the single-executable binary.

A message for binary content points to the whole file, because positions in the decoded string have no meaning for the bytes.

Among the rules that Secretlint provides, the gcp rule is the one that checks binary content: it verifies the MAC of a `.p12` file with the password that GCP uses for service account keys, and it follows the conditions above.

### Rule tests

`@secretlint/tester` lints each test file twice: once with the bytes, and once with the string only. It checks that both results are the same, because the bytes are only for speed for text.
For binary content the bytes are needed, so the tester compares the two results only for text. For binary, the snapshot is the result with the bytes.

## Architecture and sequence diagrams

```mermaid
sequenceDiagram
    participant Engine as @secretlint/node
    participant Reader as source-creator
    participant Core as @secretlint/core
    participant Rule as rule for binary
    Engine->>Reader: read file
    Reader-->>Engine: source (content getter, contentBytes = shared buffer, contentType)
    Engine->>Core: lintSource(source)
    Core->>Core: choose the view for the content type
    Core->>Rule: file(sourceCode) with contentBytes
    Rule->>Rule: check contentBytes
    Rule-->>Core: report
    Core-->>Engine: result
    Engine->>Reader: read next file (buffer is reused)
```

The lint with worker threads:

```mermaid
sequenceDiagram
    participant Main as main thread (@secretlint/node)
    participant Worker as worker threads (no rules)
    participant Core as @secretlint/core and rules
    Main->>Core: getKeywordScanPlan(config)
    Core-->>Main: plan (keywords and regular expressions as data)
    loop search for files
        Main->>Main: find files, add them to the list
        opt the search has taken long
            Main->>Worker: plan, paths and states in SharedArrayBuffer
        end
    end
    Main->>Main: lint, measure the speed
    opt the rest needs more workers
        Main->>Worker: plan, paths and states in SharedArrayBuffer
    end
    par threads claim 32 files at a time
        loop files of a worker
            Worker->>Worker: read file, detect the content type, scan keywords, check lines
            alt no rule runs for the file
                Worker->>Worker: write the state "no messages"
            else the file is binary
                Worker->>Worker: write the state "binary"
            else
                Worker-->>Main: bytes and result of the scan (memory is moved)
                Main->>Core: lintSource({ source from the bytes, keywordScanResult })
                Core-->>Main: result
            end
        end
        loop files of the main thread
            Main->>Main: read file, detect the content type, scan keywords, check lines
            opt a rule may run for the file
                Main->>Core: lintSource({ source, keywordScanResult })
                Core-->>Main: result
            end
        end
    end
    loop files with the state "binary"
        Main->>Core: lintSource({ source that reads the file when a rule reads it })
        Core-->>Main: result
    end
```

## Data model and ER diagrams

| Type | Properties | Note |
| --- | --- | --- |
| `SecretLintRawSource` | `content`, `contentBytes?`, `filePath`, `ext?`, `contentType` | Created by the caller. For text, `contentBytes` is the UTF-8 encoding of `content`. For binary, `contentBytes` is the bytes of the file and `content` is those bytes decoded as UTF-8. |
| `SecretLintSourceCode` | `content`, `contentBytes`, `hasBOM`, `filePath`, `physicalFilePath`, `ext`, `contentType`, location methods | Created by the core for the rules. `contentBytes` is new: `Uint8Array \| undefined`, read-only, valid until the lint of the source ends. |

A diagram is not needed, because a source creates one source code object for one lint.

## APIs and interfaces

### `lintSource({ source, options })`

The entry point of the core. It receives a source and the configuration, and returns a result without the content.
It reads `source.contentBytes` once at the start of the call if there are keywords to look for, and `source.content` only when a rule or the result needs it.

### Rule `create(context, options)`

A rule returns handlers, and the `file(source)` handler receives the source code object. The handler can return a promise, and the core waits for it.
`source.contentBytes` is the new property. A rule must not change the bytes, because the core and other rules read the same bytes.
`meta.supportedContentTypes` lists `text` and `binary`. `all` is removed from the type `SecretLintRuleContentType`, and the core still treats `all` as both at runtime, so a JavaScript rule or a published rule that declares `all` keeps working.

### `@secretlint/source-creator`

`createRawSource(filePath)` reads a file into its own buffer. `createFileSourceReader()` returns a reader that reads files into one shared buffer; `contentBytes` of a source is `undefined` after the reader reads the next file, and reading `content` for the first time after that throws.
These sources have the bytes in UTF-8 for a text file in UTF-16. `toUtf8Bytes(bytes)` is the conversion, and it returns the given bytes for any other file. The reader of the worker threads uses the same function.
`createLazyRawSource(filePath, contentType, onReadError)` returns a source that reads the file once, when `content` or `contentBytes` is read first. If the read fails, the content is empty and `onReadError` gets the error, and the engine reports the file as unreadable after the lint. The source does not throw, because a rule could catch the error and nobody would know that the file was not checked.

### `@secretlint/core/keyword-scan`

`createKeywordScanner(plan)` returns a scanner, and `scanner.scan(bytes)` returns a `KeywordScanResult`: the id of the plan, the keywords that were found, `hasKeyword`, `lineMatched`, and `runsRules`.
`createKeywordScanner(plan, { profile: true })` also counts the tests of lines for each pattern, and `scanner.lineTests()` returns them.
`scanner.scan(bytes, { isWhole: true })` also tests the patterns that run on the whole content.
`scanner.scan(bytes, { offset })` scans a part of a source that starts at the offset, and `scanner.scansInParts` tells whether a source can be scanned in parts. `scanner.partOverlap` is the number of bytes before and after the end of a part that have to be scanned together.
`getKeywordScanPlan({ config, locale?, contentType? })` of `@secretlint/core` returns the `KeywordScanPlan` for a configuration, or `undefined` when no rule has keywords.
The plan and the result are plain data and typed arrays, so they can be sent to another thread. `getKeywordScanTables(plan)` returns the tables for the scanners of other threads. `createKeywordScanner()` does not create tables if it gets them.
`lintSource({ source, options, keywordScanResult })` uses the result as written in "The scan as a step of its own".

`KeywordScanPlan` has `guards` next to `keywords`: `guards[i]` is `undefined`, or `{ chars, min }` for a keyword with a guard. `createKeywordScanner()` also reads `null` as no guard, which a plan has after it was sent as JSON. It has no `caseSensitive`, because no keyword is case-sensitive.

## External service integration

None.

## Data handling

The bytes of a file are in the shared buffer until the next file is read. The decoded string is kept by the source while the caller keeps the source.
Rules read the same bytes as the core and do not copy them. No file is read a second time.

## Authentication and authorization notes

None. The lint reads the files that the user of the command can read.

## Security considerations

The bytes and the content can have secrets. They stay in memory and are not written by the core.

## Deployment notes

Removing `all` from the type makes a TypeScript rule that declares `all` fail to compile until it lists `text` and `binary`. Its behavior does not change, because the core still accepts `all`.
Removing a value from a public type is an incompatible change of the public API, so this part is released in a major version, following the versioning rules of the contributing guide.

Adding `contentBytes` to the source code object does not change existing rules.
A program that calls `lintSource()` for a binary file with only the string gets no report from a rule that checks binary content after this change, while such a rule (the gcp rule for `.p12`) read the file before. The release notes tell such a caller to pass `contentBytes`. It is not a breaking change: by the versioning principle of the Product, a major release is for a change that reports more by default, and this change only reports less for such a caller.
This change is made after the built-in rules move into `@secretlint/core`. Then the built-in rules are files of the core, and their packages only re-export them and depend on the core of the same release.
So the configuration resolves a built-in rule from the core that also runs `lintSource()`, and the rule and `contentBytes` always come from the same core.
A program that imports a rule object from a newer package and passes it to `lintSource()` of an older core is not supported, as the rules ship with the core. In that case a rule that checks binary content sees no bytes and reports nothing, without reading the file.

## Alternatives considered

### Disable rules that depend on Node.js in a preset for browsers

A preset for browsers would turn off the rules that need Node.js, and the bundle would be built from it.
It was not chosen because a rule that checks binary content needs only the bytes, so giving the bytes removes the dependency instead of hiding it.
A disabled rule also stays in the bundle, because a preset imports all its rules statically, and its secrets would still not be reported in browsers.

### Give the bytes only for binary content

`contentBytes` would be `undefined` for text.
It was not chosen because the rule would then need to know when the bytes exist, and a later rule that checks text bytes, for example for speed, would need another change. The bytes cost nothing to give, because the core already has them.

### A new property of the raw source for the original bytes

A property such as `originalBytes` would be added for binary, and `contentBytes` would stay only the encoding of `content`.
It was not chosen because source-creator already gives the bytes of the file as `contentBytes` for binary, and the keyword scan already uses them. Writing the existing behavior in the documentation of the type changes nothing for callers, while a second property would make callers pass the same bytes twice.

### Keep reading the file with `node:fs` when the bytes are not given

A rule that checks binary content would read the file when `contentBytes` is `undefined`, as the gcp rule did.
It was not chosen by the maintainer: the command always gives the bytes, the rules are released with the core, and reading the file ignores `noPhysicFilePath` and keeps a Node.js import in the rule.

### Workers that run the rules

Each worker would load the configuration and the rules and run `lintSource()` for a part of the files.
It was not chosen because the start-up of a worker then depends on the rules: it was longer than the start-up of a worker without rules even with only the built-in rules, and custom rules can be of any size, so the cost is not constant.
A rule would also have to load and run in a worker, and results with content would be copied between threads.

### A native program or WebAssembly for the scan

A program in a native language would read the files and scan them on its own threads.
It was not chosen because it needs a build and a way to ship for each platform, and WebAssembly needs a way to load in each environment.
One native thread was about as fast as one JavaScript thread for this work, so the gain was only from threads, which worker threads also give.

### Start workers in the core

`lintSource()` or the core would start workers by itself.
It was not chosen because the core runs in browsers and has no way to start a thread that works everywhere. The caller starts the threads, and the core only splits the scan from the lint.

### Scan all files first, and let the main thread read the files again

The main thread and the workers would scan all files before the lint, and then the main thread would read and lint the files that have a keyword.
This was the first version of this design. It was not chosen because of a configuration with a rule without keywords: then every file has to be linted, so every file was read twice, and the lint became slower than with one thread.

### Check the lines on the main thread

A worker would hand every file that has a keyword, and the main thread would check the lines that have the keyword.
This was the version before the worker got the regular expressions. It was not chosen because a keyword selects many more files than a rule runs for, so the main thread became the limit where many files have a keyword or lines are long.
Sending the regular expressions did not make the start-up of a worker longer in the measurements.

### Select the files with a condition that is made from the regular expression

The core would read what comes before and after the keyword from the regular expression of a pattern, and a keyword would count only where this condition is true.
It was not chosen because the core would need its own parser of regular expressions, and a mistake in it would miss a secret. Testing the regular expression itself in the worker narrows down to fewer files, needs no such code, and also helps a pattern without keywords.

### A list of the file names that the rules for binary content check

A rule would declare the file extensions that it checks, such as `.p12`, and a worker would hand only the binary files with these extensions.
It was not chosen because it needs a new property of a rule, and a custom rule without the property would still get every binary file. A source that is read only when a rule reads it needs no change of a rule.

### Give large files only to one thread

One thread would lint all large files, so only one thread would need the memory for them.
It was not chosen because the memory would still grow with the largest file, and the lint would wait for that thread.

### Workers that only tell which files have a keyword

A worker would send back one flag for each file, and the main thread would scan the files that have a keyword again.
It was not chosen because the files with a keyword are then scanned twice, and it was slower than sending the hits.

### A fixed number of files for each thread

The number of threads would be the number of files divided by a constant, as ESLint does with 50 files for each worker.
It was not chosen because the time of the scan depends on the size of the files, and a constant that fits one repository does not fit another. The threads claim files from one list, so the decision can wait until the speed is measured.

### Start the workers after the search

The workers would start when all files are known, so the list would not change and the number of the workers would be decided once.
This was the version before the list could grow. It was not chosen because the search runs on one thread, and in a large repository the other cores had nothing to do for a large part of the lint.

### Start all workers at the start of the search

It was not chosen because most lints are short. The start of the workers would take longer than the lint of a small repository.

### Search for files on several threads

It was not chosen because it needs an order of the files that does not depend on the threads, and it moves the ignore files and the globs to the workers. The workers already have work during the search, so the gain is small.

### Narrow down with SIMD instructions

SIMD instructions in WebAssembly would look at 16 bytes at once and drop the parts that can not have a keyword, and the automaton would check only the rest.
It was not chosen by the maintainer, because it soon stops working as keywords are added: with only 100 more keywords, most parts were kept.
The tables that SIMD instructions can look up are small, so a character is looked up as two parts of 4 bits, and different characters mix easily. The chosen way looks up large tables with 2 whole characters as the index and combines the results of 4 positions, so the keywords mix less as they grow.
Choosing rare bytes from a table of how common each byte is was also not chosen: Secretlint does not limit the content, so the core does not assume which bytes are common.

### Read three parts of the content in turn

A sequential scan waits at every character. If the content is divided into three parts, the other two can go on while one waits, so the waits overlap and the scan gets shorter.
It still reads every character, so with the keywords of today it is slower than the n-gram filter scan. It gets faster with several times the keywords of today, but having a third method only for this was not chosen. Which method is better is mostly decided by the number of built-in rules, and that number is not expected to be much larger than in other tools.
Reading the n-gram filter itself in three parts was also not chosen, because it does not get faster. The filter does not wait for the result before, so there is no wait to make shorter.

### Narrow down with only 2-grams or only 4-grams

With only 2-grams, the automaton has to read all blocks that are kept because the characters of different keywords mix. With only 4-grams, each block needs lookups of a large table for 4 places, so also the places that are skipped take time.
Both were slower than narrowing down with 2-grams and then checking with 4-grams.

### Choose the method by the number of keywords

It was not chosen because a few common keywords leave more blocks than many rare ones. The matcher counts the blocks that are left instead.

### Look for long runs of characters that look like a secret

Many secrets have a long run of letters and digits after the keyword. Only the places with such a run would be checked.
It was not chosen because source code also has many long names, so not many places were dropped. It would also need guards for many more rules.

### Check the guards after the scan

The scan would record every place of a keyword as today, and a second step would drop the places whose guard is not met.
It needs no change of the scan loop. It was not chosen because the cost of a short keyword is the recording itself: in the measurement above it was about 1.4 times slower than the check in the loop.

### A regular expression as the guard

The guard would be any regular expression that is tested at the place of the keyword.
It was not chosen because a regular expression can go back in the content, so its cost has no limit that the core can state, and the check would depend on how each guard is written. A set of characters and a count is one loop over a table.

### A second automaton for longer keywords

The scan would look for a longer string that has the keyword, in place of a guard.
It was not chosen because what follows a short prefix is random characters of the key. No longer fixed string exists.

### Read a file by the bytes of its name

The file names are listed as bytes, and a file whose name is not valid UTF-8 is opened by them.
It was not chosen because a file path is a string in the whole of Secretlint: the patterns, the ignore files, the results, and the formatters. Two names in one directory can become the same string, so looking up the file again from the string can miss a file without telling it.

### Decide the content type by the file extension

A list of extensions, such as the one of `istextorbinary`, tells the type of a known extension without reading the bytes.
It was not chosen because an extension can be wrong, the lists need updates, and the bytes are read for the lint anyway.

### Treat only valid UTF-8 as text

A file that is not valid UTF-8 would be binary.
It was not chosen because the rules for text would then not run for a source file in an encoding such as Shift_JIS or Latin-1, and a secret in ASCII in it would be missed. It also has to read the whole file.

### Treat every file with a NUL byte as binary

This is the check that Git has, and it needs only one search for a byte.
It was not chosen because text with a NUL byte exists, and a secret in it would be missed without a message. Examples are the private keys that MySQL generates, which end with a NUL byte, source code with a NUL byte in a string, and a file to which Windows PowerShell 5.1 appended UTF-16 with `>>`.
Some binary files, such as a tar archive of text, become `text` in return. This costs little, because the rules look for distinct formats.

### Let a user choose the content type

An option or a setting would tell that a file is text or binary, as `.gitattributes` of Git does.
It was not chosen because a binary file is skipped without a message, so a user does not know when the option is needed. Reading a file as text in doubt needs no option.

### List the signatures of binary formats

A file would be binary if it starts with the signature of a known format, such as ELF or PNG.
It was not chosen because the list needs updates, and a format that is not in the list would be text.

### Scan the bytes of UTF-16 without converting them

The keyword matcher would read two bytes for a character, or have tables for UTF-16.
It was not chosen because every part that reads bytes, such as the prefilter, the guards, and the rules, would need a second form for a rare kind of file.

### Guess UTF-16 without a byte order mark

A text in ASCII has a NUL byte in every second byte in UTF-16, so the encoding could be guessed from it.
It was not chosen because the Product does not guess an encoding. A guess can be wrong, and it is not clear which encodings would be next.

## Open questions

- The open questions of the Requirements: an option, and a limit for many cores.
- With a rule without patterns and keywords, or with a pattern that reports a file by its path, the main thread is the limit: workers still make a large lint shorter, but less, and a lint that is just long enough to start workers can become a little slower. A pattern of a path could be checked before a file is handed, because the main thread has all paths.
