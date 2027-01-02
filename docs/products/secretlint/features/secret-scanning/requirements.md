# Secret scanning

[日本語](requirements.ja.md)

## About this document

Secret scanning lints the content of files, of STDIN, or of a source given by a program with the configured rules, and reports the secrets that the rules find.
The parent Product is [Secretlint](../../product.md).

This document is written for the part of the feature that a change needs: what content is linted, how text and binary content are told apart, which rules run for each kind of content, and what a rule receives.

### Scope

- The sources that are linted: files, the STDIN content, and a source that a program passes to `@secretlint/core`
- The content type of a source: text, binary, or unknown
- Which rules run for each content type
- The content and the information about the source that a rule receives
- The same results in Node.js and in browsers
- Looking for the keywords of rules in the content, which decides the rules that run for a source
- Keeping a keyword useful when it is short or common, with a guard: a condition on the characters after the keyword
- Scaling to a very large number of files, by using several CPU cores to look for keywords
- Looking for keywords apart from the lint, for a program that calls `@secretlint/core`

### Out of scope

- Choosing files from globs and ignore files. It belongs to the feature "File selection".
- Loading the configuration. It belongs to the feature "Configuration loading".
- How each rule decides that a value is a secret. It belongs to the feature "Rules and rule presets".
- Disable comments. They belong to the feature "Ignoring by comment".
- Masking secret values in messages. It belongs to the feature "Secret masking in results".
- Showing the results. It belongs to [Result output](../result-output/requirements.md).
- Text encodings other than UTF-8 and UTF-16 with a byte order mark. The Product does not guess the encoding of text.
- How a rule declares keywords and declarative patterns. It belongs to the feature "Rules and rule presets".
- How the declarative patterns of rules are checked after the keywords are found. It is not written yet.

## User stories

### Find a secret in a text file

As a developer, I want the secrets in the text files of a repository to be reported so that I can remove them before the commit.

**Acceptance criteria:**

Scenario: When a text file has a secret, the rule that detects it reports it

- Given: A UTF-8 text file has a value that an enabled rule reports.
- When: The developer runs `secretlint` for the file.
- Then: The result of the file has a message of the rule, with the line and column of the value.

Scenario: When a text file starts with a byte order mark, the location does not count it

- Given: A UTF-8 text file starts with a byte order mark and has a secret on the first line.
- When: The developer runs `secretlint` for the file.
- Then: The column of the message is the same as for the file without the byte order mark.

Scenario: When a text file is in UTF-16 with a byte order mark, its secrets are reported

- Given: A file such as a `.env` that a tool on Windows saved is in UTF-16, little endian or big endian, starts with a byte order mark, and has a value that an enabled rule reports.
- When: The developer runs `secretlint` for the file.
- Then: The result of the file has the same message, with the same line and column, as for the same text in UTF-8.

Scenario: When a text file has a NUL byte, its secrets are reported

- Given: A private key file ends with a NUL byte, as MySQL generates it, and an enabled rule reports private keys.
- When: The developer runs `secretlint` for the file.
- Then: The result of the file has the message about the private key.

### Find a secret in a binary file

As a developer, I want a secret that is stored as a binary file, such as a GCP service account key in the PKCS#12 format (`.p12`), to be reported so that I do not commit it.

**Acceptance criteria:**

Scenario: When a `.p12` file is a GCP service account key, the gcp rule reports it in Node.js

- Given: A `.p12` file is a GCP service account key, and the gcp rule is enabled.
- When: The developer runs `secretlint` for the file.
- Then: The result of the file has the `PrivateKeyP12` message of the gcp rule with the file name.

Scenario: When a binary file is linted, the rules for text do not run

- Given: A binary file, such as an image, happens to have bytes that look like a token, and only rules for text are enabled.
- When: The developer runs `secretlint` for the file.
- Then: The result of the file has no message.

### Lint content in a browser

As a tool integrator, I want to lint content with `@secretlint/core` and the recommended preset in a browser so that my tool finds secrets without Node.js.

**Acceptance criteria:**

Scenario: When text content is linted in a browser, the result is the same as in Node.js

- Given: A tool in a browser has text content with a secret, and the recommended preset.
- When: The tool calls `lintSource()` with the content.
- Then: The result has the same messages as the lint of the same content in Node.js.

Scenario: When the bytes of a `.p12` file are linted in a browser, the result is the same as in Node.js

- Given: A tool in a browser has the bytes of a `.p12` file that is a GCP service account key.
- When: The tool calls `lintSource()` with the file name, the bytes, the content type `binary`, and the recommended preset.
- Then: The result has the `PrivateKeyP12` message of the gcp rule, the same as the lint of the file in Node.js.

Scenario: When a `.p12` source is linted without its bytes, nothing is reported and no file is read

- Given: A program has only the content of a `.p12` file as a string, and the gcp rule is enabled.
- When: The program calls `lintSource()` with the file name and the string, without the bytes.
- Then: The result has no message for the file, and no error is thrown. Secretlint does not read the file from the disk, in Node.js or in a browser.

### Lint the STDIN content

As a developer or an AI agent, I want to lint content from STDIN with a file name so that I can check content that is not saved as a file.

**Acceptance criteria:**

Scenario: When content is given from STDIN, it is linted as text with the given file name

- Given: Content with a secret.
- When: The user runs `secretlint --stdinFileName=secret.txt` with the content on STDIN.
- Then: The result has the file name `secret.txt` and the message of the rule.

### Lint the other files when a file can not be read

As a developer, I want one file that can not be read not to stop the lint, so that the secrets in the other files are still reported.

**Acceptance criteria:**

Scenario: When a file can not be read, it is reported and the other files are linted

- Given: A directory has a file that can not be read, such as a file whose name is not valid UTF-8, and another file that has a secret.
- When: The developer runs `secretlint "**/*"`.
- Then: The result of the first file has an error that says the file can not be read. The result of the other file has the message of the rule. The exit status is 1.

Scenario: When the file that can not be read is ignored, it is not reported

- Given: A file whose name is not valid UTF-8 is matched by a pattern of `.secretlintignore`, and no other file has a secret.
- When: The developer runs `secretlint "**/*"`.
- Then: No message is reported, and the exit status is 0.

### Lint a very large number of files

As a developer of a repository with a very large number of files, I want the time of the lint to scale with my machine, not only with one CPU core, so that Secretlint stays usable as the repository grows. The results are the same, and there is nothing to set up.

**Acceptance criteria:**

Scenario: When many files are linted, the results are the same and the lint ends sooner

- Given: A repository has tens of thousands of files, and the machine has several CPU cores.
- When: The developer runs `secretlint "**/*"`.
- Then: The output and the exit status are the same as with one CPU core, with the results in the same order, and the lint takes less time.

Scenario: When few files are linted, no other CPU core is used

- Given: A repository has a few hundred small files.
- When: The developer runs `secretlint "**/*"`.
- Then: Secretlint does not start work on another CPU core, and the results are the same as before.

Scenario: When a rule is a custom rule, it runs as before

- Given: The configuration has a custom rule that keeps state in its module.
- When: The developer lints many files.
- Then: The rule is loaded once and runs for one file at a time, as with one CPU core.

Scenario: When the work on another CPU core fails, the lint still ends with the same results

- Given: Many files are linted, and the work that Secretlint started on another CPU core fails.
- When: The lint goes on.
- Then: The results are the same as with one CPU core, and no error is shown for the failure.

Scenario: When a text file is very large, the memory does not grow with it

- Given: A repository has many files, and one of them is a very large text file with line breaks that no rule runs for.
- When: The developer runs `secretlint "**/*"`.
- Then: The results are the same as for reading the whole file at once, and the peak memory is about the same as without the large file.

### Look for keywords in the threads of a tool

As a tool integrator, I want to look for keywords apart from running the rules so that my tool can do that work in its own threads, such as Web Workers, while the rules run in one place.

**Acceptance criteria:**

Scenario: When the result of looking for keywords is given, the lint has the same result

- Given: A tool looked for the keywords of the configuration in the bytes of a source.
- When: The tool calls `lintSource()` with the source and that result.
- Then: The result is the same as `lintSource()` without it, and Secretlint does not look for keywords in the bytes again.

Scenario: When the given result is for other keywords, it is not used

- Given: A tool has a result of looking for the keywords of another configuration.
- When: The tool calls `lintSource()` with the source and that result.
- Then: The result is the same as `lintSource()` without it.

### Keep the lint fast when a secret has a short prefix

As a developer, I want the lint to stay fast when a rule for a service whose keys start with a short or common string, such as `00` or `SK`, is enabled, so that the support of such a service does not make every lint slower. The results are the same, and there is nothing to set up.

**Acceptance criteria:**

Scenario: When the keyword is in the content but its guard is not met, the pattern does not run

- Given: An enabled rule has a pattern for a key that is `00` and then 40 letters, digits, `_`, or `-`, and the pattern declares this as a guarded keyword. A file has `00` in many places, such as `1000`, and no place has 40 such characters after it.
- When: The developer runs `secretlint` for the file.
- Then: The result of the file has no message, and the pattern does not run for the file.

Scenario: When the guard is met, the secret is reported as without the guard

- Given: The same rule, and a file that has a key of that form.
- When: The developer runs `secretlint` for the file.
- Then: The result has the message of the rule, with the same line and column as a rule that declares only the keyword `00`.

## KPIs

None for this part of the feature.

## Functional requirements

### Tell the content type of a source

**Overview:** Each source has a content type: text, binary, or unknown. The content type decides which rules run.

**Input:** A file path and the bytes of the file, or the content type that a program gives.

**Output:** The content type of the source, which is also shown in the result.

#### Applicable conditions

##### Files

For a file, Secretlint decides the content type by whether the content can be read as text, not by the file name.
In doubt, a file is text. A secret in a file that is wrongly binary is missed without a message, and a user can not change the content type of a file.
A file that is wrongly text only takes a little more time, because the rules look for distinct formats. Decided by the maintainer.

So a file is binary only if the part near its start has a NUL byte, is not valid UTF-8, and has another control character that text does not have. Any other file is text.
A NUL byte alone does not make a file binary, because text can have one: MySQL writes a NUL byte at the end of the private keys that it generates, and source code can have one in a string.
So an image whose name ends with `.txt` is binary, and a text file whose name ends with `.png` is text.
A text file in another encoding that has no NUL byte is text, and a secret in ASCII in it is found.

A file that starts with the byte order mark of UTF-16 is the exception: the bytes `FF FE` for little endian, or `FE FF` for big endian. ASCII characters in UTF-16 have NUL bytes, so Secretlint looks for a NUL character of UTF-16, which is 2 bytes, instead of a NUL byte.
Without such a character near its start, the file is text, and it is read as UTF-16.

| Start of the file | Content type |
| --- | --- |
| The byte order mark of UTF-16, without a NUL character near the start | Text, read as UTF-16 |
| The byte order mark of UTF-16, with a NUL character near the start, such as a file in UTF-32 little endian | Binary |
| Anything else, with a NUL byte and another control character that text does not have, and not valid UTF-8, such as an image | Binary |
| Anything else | Text, read as UTF-8 |

The encoding is not guessed from NUL bytes. UTF-16 without a byte order mark is text in most cases, but it is read as UTF-8, so a secret in it is not found.
The same is true for a part in UTF-16 in a file that starts as UTF-8. A secret in the UTF-8 part is found.

A file is never unknown. Unknown is only for a file that can not be read, and for a source from a program.

##### STDIN

The STDIN content is always text, and it is read as UTF-8. UTF-16 is read only from files.

##### A source from a program

A program that calls `@secretlint/core` gives the content type of the source.

### Run the rules for the content type

**Overview:** A rule declares the content types it supports, and it runs only for them.

**Input:** The content type of the source and the enabled rules.

**Output:** The messages of the rules that ran.

#### Applicable conditions

##### Supported content types

A rule lists the content types it supports: `text`, `binary`, or both. A rule that checks both lists both, so the supported types can be read from the rule as they are.
For text content, the rules that list `text` run.
For binary content, the rules that list `binary` run.
A rule that still declares `all` runs for both, as before, so existing custom rules keep working. The rules that Secretlint provides do not use `all`.
For unknown content, all rules run.

##### Rules that check binary content

Among the rules that Secretlint provides, only the gcp rule checks binary content, for `.p12` files.

### Look for the keywords of rules in the content

**Overview:** A rule can declare keywords: words that every secret it reports has. Secretlint looks for the keywords of all enabled rules in the content, and runs a rule only for content that has one of its keywords. This keeps the lint fast, and it does not change the results.

**Input:** The content of a source and the keywords of the enabled rules.

**Output:** The rules and the patterns that run for the source.

#### Applicable conditions

##### The same results

The results are the same as the results of running every rule on the whole content.
Looking for keywords only skips work that reports nothing.

##### Any content

Secretlint does not limit the content that it lints: source code in any language, data, logs, and generated files are all linted.
So looking for keywords does not assume what the content is like, such as which characters are common in it.
It uses only the keywords of the enabled rules.

##### The number of keywords

The number of keywords grows as rules are added.
When keywords are added, the time of looking for keywords can get a little longer, but it has a limit that does not depend on how many there are. There is no number of keywords from which the lint suddenly becomes slow.
This is checked with 10 to 20 times the rules that Secretlint has, about 1,000 rules or more. Decided by the maintainer.

##### Keywords that are short or common

A keyword keeps the lint fast only when it is rare in content that has no secret.
The service decides the format of its keys, and Secretlint can not change it. A key of a well-known service can start with a short or common string, such as `00` or `SK`, and such a string is in almost every file.
With such a keyword, the pattern runs for almost every file, and the lint becomes slower for every user of the rule.

Secretlint does not solve this by reporting a value because a word such as the name of the service is near it. A rule finds a secret by the format of the secret itself, following "Reduce false positives" of the [Product](../../product.md).
So a keyword can have a guard: a condition on the characters that follow the keyword, which every secret of the pattern meets. A keyword with a guard is a guarded keyword.
Where the guard is not met, Secretlint treats the keyword as not found.

- **Only what is always true.** A guard says which characters follow the keyword, and how many of them at least. Where the guard is not met, the pattern can not match. So a guard only skips work that reports nothing, and "The same results" holds with guards.
- **A cost with a limit.** Secretlint checks a guard by reading the characters after the keyword, at most the count that the guard states, and it never goes back in the content. The time of looking for keywords still grows only with the size of the content.
- **Any content.** A guard uses only what the rule declares. It does not assume what the content is like.
- **Everywhere keywords are looked for.** A guard is data, as a keyword is. It is checked in the lint, on several CPU cores, and in the step that a program runs apart from the lint, and no rule is loaded for it.
- **A guard that is looser than needed only costs time.** The results are still the same. `--profile` shows how many times a guarded keyword was found and how many times its guard was met, so a rule author can see a guard that does not help. See [Performance profile](../performance-profile/requirements.md).

How a pattern declares a guarded keyword belongs to [Rules and rule presets](../rules-and-presets/requirements.md).
How the tests of a rule find a guard that rejects a secret belongs to [Custom rules](../custom-rules/requirements.md).

##### Content without keywords

For a source that has no keyword, a rule that declares keywords does not run.
A rule or a pattern that declares no keyword runs for every source.

##### Text only

Keywords are used for text content. A rule that runs for binary content runs for every binary source.

##### Nothing to set up

A user does not enable it or configure it.

### Scale to a very large number of files

**Overview:** The time of the lint should not grow only in proportion to the number of files on one CPU core. When the command or the Node.js API lints many files, Secretlint looks for keywords on several CPU cores at the same time. The rules run in one place, one file at a time, as before.

**Input:** The files to lint and the keywords of the enabled rules.

**Output:** The same results as with one CPU core.

#### Applicable conditions

##### Scaling

With one CPU core, the time of the lint grows in proportion to the number and the size of the files, and a very large repository has to wait for that one core.
With several CPU cores, the lint of a very large number of files takes less time than with one core, and the more files there are, the larger the difference is.
The lint of a small number of files does not become slower for this.

##### Why looking for keywords is the part to do at the same time

Secretlint runs on Node.js, and Node.js runs JavaScript on one thread.
So files are linted one after another, and with many files the time of the lint has a limit that one CPU core sets.
Most of that time goes to looking for keywords.
Running the rules costs little, because the rules run only for the few sources that the keywords select.
So what Secretlint does at the same time on several CPU cores is the part that narrows down the sources: reading the files and looking for keywords.

##### Starting before all files are found

Finding the files to lint also takes time, and it is done on one CPU core. In a very large repository it is a large part of the lint.
So the other CPU cores start to read files and look for keywords while the files are still searched.
A program that calls the Node.js API can also give the files while it finds them.

##### Narrowing down to the files that a rule runs for

A keyword alone selects more files than the rules report for. For example, a keyword such as `https://` is in many files, and a pattern matches only a few of them.
So the part that is done on several CPU cores narrows down to the files that a rule runs for: it also tells the content type of a file, and it tests the regular expressions of the patterns, on the lines that have a keyword or on the whole content.
This is the same for the patterns of the built-in rules and for the patterns that a user writes in the configuration, with or without `keywords`. A user does not know which keywords are common in the linted files, so a common keyword must not make the lint much slower.
The place where the rules run gets only the files that a rule runs for, so it does not become the limit when many files have a keyword.

##### A file is read once

Reading files can be the largest part of the time, more than looking for keywords, depending on the machine.
So reading is also done on several CPU cores, and most files are read only once.
Two kinds of files can be read again: a very large text file that a rule runs for, and a binary file whose content a rule reads.

##### The memory

A CI runner and a container have a limit of memory, so the memory that the lint needs is kept small:

- Using another CPU core does not need another copy of the list of files.
- A large text file is read as a whole only if a rule runs for it, or if it has a very long line.
- A large binary file is read as a whole only if a rule reads its content.
- If a rule runs for every file, the files that wait for the rules are limited by their size, so their contents do not pile up in memory when there are many files.

This does not change the results.
It does not apply to the `mask-result` formatter, which needs the content of every file.

##### Rules without keywords

A pattern without keywords is tested on every file, and this is also done on several CPU cores. Only the files that it matches reach the rules.
A rule that has code instead of patterns, and no keywords, runs for every file, so every file reaches the rules. A pattern that reports a file by its path is the same.
Reading the files, looking for keywords, and testing the patterns are still done on several CPU cores. The rules run in one place, so in this case the time of the rules sets the limit.

##### The cost of starting

Starting work on another CPU core takes time, and that time is lost when the lint is short.
Secretlint keeps this cost small: no rule is loaded on another CPU core, so the cost does not grow with the code of the rules in the configuration.
What another CPU core gets from the rules is data: the keywords and the regular expressions of the patterns.

##### The same results

The messages, the order of the results, the output, and the exit status are the same as with one CPU core.
A report is created only by a rule, from the content that the rule reads.

##### When other CPU cores are used

Starting work on another CPU core has a cost, so Secretlint does not start it when the lint is too short to gain from it, such as a lint of few files.
How the work is divided between the CPU cores, and how many are used, is decided in the Design from measurements.

##### The number of CPU cores

Secretlint uses at most the number of CPU cores that the operating system gives to the process.

##### Rules

Rules are loaded once and run on one thread.
A rule does not need to be safe for threads, and a custom rule needs no change.

##### Where it applies

It applies to linting files with the command and with `@secretlint/node`, in every way the command is distributed, including the single-executable binary.
It does not apply to the STDIN content, which is one source.

##### The core starts no thread

`@secretlint/core` does not start threads, so it runs in browsers as before.
The caller of the core chooses where to look for keywords. See "Look for keywords apart from the lint".

##### Nothing to set up

A user does not enable it or configure it.

##### Seeing what happened

`--profile` runs the lint in the same way as without it, and shows how many threads looked for keywords, with the time and the number of files of each thread. See [Performance profile](../performance-profile/requirements.md).

#### Exceptional behavior

##### The `mask-result` formatter

Other CPU cores are not used, because the formatter needs the content of every file.

##### A failure on another CPU core

When the work on another CPU core fails, the files of that work are linted as with one CPU core.

##### A file that can not be read

The result is the same as with one CPU core. See "Report a file that can not be read".

##### The search for files fails

The lint fails with the same error as with one CPU core, also when other CPU cores have already read files.

##### A file that changes during the lint

When a rule runs for a file, the keywords and the rules use the same content, so a change of the file during the lint can not make them differ.
If the file is read again for the rule, the keywords are looked for again in the content that was read.

### Report a file that can not be read

**Overview:** A file that is chosen for the lint and can not be read is reported as an error of that file, and the lint goes on with the other files.

**Input:** The files to lint.

**Output:** For a file that can not be read, a result with one error message that has the reason. For the other files, the same results as without that file.

#### Applicable conditions

##### Why it is an error

The file may have a secret, and nobody checked it. If the lint succeeded, the developer would take the file as checked.
A developer who does not need the check of the file excludes it with the ignore settings.

##### File names

Secretlint supports file names in UTF-8. A file whose name has other bytes can not be read, and the message says so.

#### Exceptional behavior

##### The `mask-result` formatter

Secretlint stops with the error and outputs nothing, because the output would silently miss the content of the file.

### Look for keywords apart from the lint

**Overview:** A program that calls `@secretlint/core` can look for keywords as a separate step, and give the result to `lintSource()`. The step also tells if a rule runs for the source. So the program can do this step in its own threads.

**Input:** A configuration, and the bytes of a source.

**Output:** What to look for, as data that can be sent to another thread. The result of looking for it in the bytes. The result of the lint.

#### Applicable conditions

##### Without rules

Looking for keywords needs only the keywords, and testing the patterns needs only their regular expressions. Both are data. The step does not load rules or the configuration, and it does not depend on Node.js.

##### The same result

`lintSource()` with the result of this step returns the same result as without it.

##### Sources that no rule runs for

The result tells if a pattern matches the source, or if the source has a keyword of a rule that has code instead of patterns. If neither is true, no such rule runs.
The program can tell from the configuration whether a rule runs for every source, whatever this step finds. If no rule does, the program does not need to lint a source that no rule runs for.

#### Exceptional behavior

##### A result for other keywords or patterns

`lintSource()` does not use a result that is not for the keywords and the patterns of its configuration and the content type of the source. It looks for keywords by itself.

##### A result for other bytes

The program gives a result only for the same bytes as the source. `lintSource()` can not check it.

### Give the source to a rule

**Overview:** A rule receives the content of the source and information about it.

**Input:** The source being linted.

**Output:** What a rule can read: the content as a string, whether it had a byte order mark, the file path, the path of the file on the disk, the file extension, the content type, and conversions between positions and indexes in the content.

#### Applicable conditions

##### The content

The content is the text of the source, without the byte order mark. A file is decoded as UTF-8, or as UTF-16 if it has the byte order mark of UTF-16.
For binary content, the content is also the bytes decoded as UTF-8, so bytes that are not valid UTF-8 are replaced and the original bytes can not be read from it.

##### The bytes

A rule also receives the bytes of the source when the caller gives them, for every content type.
For a file linted by the command, the bytes are always given.
For the STDIN content, the bytes are not given.
The bytes are the bytes of the file as they are: for binary content they are the original bytes, and for text they include the byte order mark if the file has one.
For a text file in UTF-16, they are the bytes of the same text in UTF-8. So the bytes of text are always in one encoding, and a rule does not need to know the encoding of the file.
The bytes can be read until the lint of the source ends. A rule that keeps them after that copies them.

##### Rules that need the bytes

A rule that checks binary content, such as the gcp rule for `.p12` files, uses the bytes and does not read the file.
So the rule gives the same result in Node.js, in browsers, and in the single-executable binary.

##### The path of the file on the disk

The path of the file on the disk is available when the source is a file and the caller allows it.
The rules that Secretlint provides do not read files from it.

#### Exceptional behavior

##### The bytes are not given

When a rule needs the bytes and the caller does not give them, the rule reports nothing for that check, and the lint does not fail.

## Data requirements

### Required data

- **Source:** The content to lint, its file path or the name given for STDIN, the file extension, and the content type. A source from a file also has the bytes of the file during the lint, and rules can read them.
- **Result:** The file path, the content type, and the messages. The result does not have the content.

### Relationships

A source produces one result.

### Personal information

None is collected by Secretlint. A linted file can have any data, including secrets and personal information, and Secretlint keeps it only in memory during the lint.

## External service dependencies

None. The lint runs in the process of Secretlint, and rules do not connect to services.

## Security considerations

The content of a source can have secrets. Secretlint reads it only in memory, and does not write it anywhere except the output that the user chooses, such as the `mask-result` formatter.

## Open questions

- A directory that can not be read, such as one whose name is not valid UTF-8, is skipped without a message. Should it be reported in the same way as a file? Choosing files belongs to [File selection](../file-selection/requirements.md).
- Is an option needed to turn off other CPU cores or to limit their number? ESLint has `--concurrency`.
- Should the number of CPU cores have a limit on a machine with many cores? It was measured only on 4 cores. ripgrep limits it to 12.
- With a pattern that reports a file by its path, every file reaches the rules, which run on one thread. Should the paths be checked before that?
