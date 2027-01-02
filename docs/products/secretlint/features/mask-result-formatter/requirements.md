# mask-result formatter

[日本語](requirements.ja.md)

## About this document

The `mask-result` formatter outputs the content of a file with its secrets replaced by `*`, so that the content can be shared or saved without the secrets.
The parent Product is [Secretlint](../../product.md).

### Scope

- The output of the `mask-result` formatter
- Masking a file in place with `--output`
- Files that can not be masked

### Out of scope

- Masking of secret values in messages. It belongs to the feature "Secret masking in results".
- How a formatter is chosen, and the exit status of the command. They belong to [Result output](../result-output/requirements.md).

## User stories

### Get the content without secrets

As a developer, I want the content of a file with its secrets masked so that I can share or keep the file, such as a shell history.

**Acceptance criteria:**

Scenario: When a file has a secret, the output is the content with the secret replaced by `*`

- Given: A text file has a value that an enabled rule reports.
- When: The developer runs `secretlint` for the file with `--format=mask-result`.
- Then: The standard output is the content of the file, and each character of the reported value is replaced by `*`. The other characters and the length of the content are the same as the file.

Scenario: When a file has no secret, the output is the content as it is

- Given: A text file has no value that an enabled rule reports.
- When: The developer runs `secretlint` for the file with `--format=mask-result`.
- Then: The standard output is the content of the file without any change.

Scenario: When `--output` is the same file, the file is replaced by the masked content

- Given: A text file `.zsh_history` has a secret.
- When: The developer runs `secretlint .zsh_history --format=mask-result --output=.zsh_history`.
- Then: `.zsh_history` has the masked content. The standard output is empty.

Scenario: When several files are linted, the output is the masked contents joined in the order of linting

- Given: Two text files are linted.
- When: The developer runs `secretlint` for the files with `--format=mask-result`.
- Then: The standard output is the masked content of the first file followed by the masked content of the second file, without a separator.

Scenario: When a binary file is linted, the command fails without output

- Given: A binary file is one of the linted files.
- When: The developer runs `secretlint` for the files with `--format=mask-result`.
- Then: The standard error shows that a binary file is not supported. No masked content is output. The exit status is 2.

Scenario: When a file that is not valid UTF-8 is masked in place, only the secrets are changed

- Given: A text file has a secret and bytes that are not valid UTF-8, such as a `.zsh_history` that has commands in Japanese, or a text file in Shift_JIS.
- When: The developer runs `secretlint` for the file with `--format=mask-result` and `--output` to the same file.
- Then: The reported value is masked in the file. All other bytes of the file are the same as before. The exit status is 0.

Scenario: When a UTF-16 file with a byte order mark is masked in place, it stays in UTF-16

- Given: A text file in UTF-16 with a byte order mark has a secret.
- When: The developer runs `secretlint` for the file with `--format=mask-result` and `--output` to the same file.
- Then: The reported value is masked in the file. The file is still in UTF-16, and all other bytes are the same as before. The exit status is 0.

Scenario: When the file of `--output` is given as an argument that is read as a glob and the glob does not select it, the command fails and writes nothing

- Given: A directory has `notes/[id].txt` and `notes/i.txt`.
- When: The developer runs `secretlint "notes/[id].txt" --format=mask-result --output="notes/[id].txt"`.
- Then: The standard error shows that the argument is read as a glob, and names `--no-glob`. `notes/[id].txt` is not written. The exit status is 2.

Scenario: When a file is changed during the lint, the command fails and writes nothing

- Given: Another program changes the linted file while Secretlint lints it.
- When: The developer runs `secretlint` for the file with `--format=mask-result` and `--output`.
- Then: The standard error shows that the file was changed. The file of `--output` is not written. The exit status is 2.

Scenario: When an empty file is linted, the output for the file is empty and the command succeeds

- Given: An empty file and a text file without a secret are linted.
- When: The developer runs `secretlint` for the files with `--format=mask-result`.
- Then: The standard output is the content of the text file only. The exit status is 0.

## KPIs

None. No metric is defined for this feature.

## Functional requirements

### Masked output

**Overview:** Outputs the content of each linted file with the reported values masked.

**Input:** `--format=mask-result`, and the files or the STDIN content to lint.

**Output:** The masked contents of all linted files as one text.

#### Applicable conditions

A reported value is the range of a message. Every message is used, whatever its severity is.
Each character of the range is replaced by one `*`, so the length of the content does not change.
The content of every linted file is output, whether the file has messages or not. An empty file adds nothing to the output.
Messages about problems of the configuration file are not output with `mask-result`.

##### Behavior for each kind of content

| Kind of content | Output of `mask-result` | Exit status |
| --- | --- | --- |
| Text file with a secret | The content with each reported value replaced by `*` | 1 when a message has the severity error, otherwise 0 |
| Text file without a secret | The content as it is | 0 |
| Empty file | Nothing | 0 |
| Binary file | Nothing for all files. The standard error shows that a binary file is not supported | 2 |
| Text file that is not valid UTF-8 | With `--output`, the bytes of the file with each reported value replaced by `*`. On the standard output, the same as text, where the bytes that are not valid UTF-8 are replaced | The same as other text files |
| Text file in UTF-16 with a byte order mark | With `--output`, the bytes of the file in UTF-16 with each reported value replaced by `*`. On the standard output, the same text in UTF-8 | The same as other text files |
| STDIN content | The content with each reported value replaced by `*` | 1 when a message has the severity error, otherwise 0 |
| Configuration file with a problem | Nothing. The messages about the configuration are not output | Not changed by these messages |

With `--output`, the exit status is 0 unless the command fails with the status 2, as [Result output](../result-output/requirements.md) describes.

#### Exceptional behavior

##### A binary file

The command fails with an error, and outputs nothing for all files.
`mask-result` is basically used for one file, so a binary file is treated as an error instead of being skipped.

##### A file that is not valid UTF-8

zsh saves some characters of its history in its own encoding, so a `.zsh_history` that has such characters is not valid UTF-8.
With `--output`, only the reported values are changed, so replacing the file does not break it.
The standard output is for reading, so it does not keep the bytes that are not valid UTF-8.

##### A file that is changed during the lint

With `--output`, the command fails with an error and writes nothing. The positions of the reported values are for the linted content, so masking another content could leave a secret.

##### The file of `--output` that the argument does not select

An argument with a glob character is a glob, also when a file of that name exists (see the feature "File selection"). So `notes/[id].txt` as an argument can select `notes/i.txt` and not the file `notes/[id].txt`. Writing the result to `--output` would replace the file with the content of another file. When an argument is the path of the file of `--output`, is read as a glob, and the files that it selects do not have that file, the command fails with an error and writes nothing. With `--no-glob`, the argument is the path.

## Data requirements

### Required data

- **Content of the linted file:** The whole content of each linted text file, as it was linted. It is kept for all linted files during one run.
- **Ranges of messages:** The start and end of each reported value in the content.

### Relationships

Each range points into the content of the same file.

### Personal information

None is collected. The output has the same text as the linted file, except the masked values.

## External service dependencies

None.

## Security considerations

The output must be the content that the rules checked. If the output had newer content of the file, a secret that no rule checked could be output without masking.
A value that no enabled rule reports stays in the output as it is.

## Open questions

None.
