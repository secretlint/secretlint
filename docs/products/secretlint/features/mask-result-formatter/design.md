# mask-result formatter design

[日本語](design.ja.md)

## About this document

This document describes how the [mask-result formatter](requirements.md) of [Secretlint](../../product.md) is realized.

### Audience

People and agents who change the `mask-result` formatter or the data that formatters receive.

### Prerequisites

The Requirements of this feature, and the Requirements of [Result output](../result-output/requirements.md), which describe how a formatter is chosen and how its text is output.

### Outside this document

How a formatter is loaded and how the output is written. How rules decide the range of a message.

## Implementation approach

`mask-result` is a formatter of Secretlint itself in `@secretlint/formatter`.
It receives the lint results of all files, like every formatter, and returns the masked contents as one text.

For each lint result, the formatter gets the content of the file by calling `getSource` of the formatter options with the file path of the result.
It then masks the content with `applyMask` of `@secretlint/core`, which replaces the range of each message with `*` of the same length.
The ranges do not count a byte order mark, so `applyMask` masks the content after it, and keeps it in the output.
The masked contents are joined in the order of the results, without a separator.

The formatter throws an error when the content type of a result is binary, and when the content is not available: `getSource` is missing or returns `undefined`.
An empty string is a content, so an empty file is masked to an empty text and is not an error.

### Writing to a file

The output of the formatter is a string, and the decoding has lost the bytes that are not valid UTF-8. So when `--output` is given for files, the command does not write the output of the formatter. It masks the bytes of the files from the lint results, in three parts:

- The engine (`@secretlint/node`) lints, and returns `results` next to `output`. It does not mask bytes or write a file.
- `applyMask(content, messages)` of `@secretlint/core` returns the masked bytes for the bytes of a file. It does not read or write a file, so any program can use it with the results of a lint.
- The command calls `applyMask` for each file, joins the bytes in the order of the results, and writes them to the file of `--output`.

A range of a message has indexes in the decoded string. `applyMask` divides the bytes into valid characters and runs of invalid bytes, and finds the bytes of a range from the lengths of the decoded parts. It writes one `*` for each index, so the result for valid UTF-8 is the same as the output of the formatter.
If a range has a part of a run of invalid bytes, the whole run is masked, because masking too much is safer than leaving a part of a secret.

For bytes that start with the byte order mark of UTF-16, `applyMask` writes each `*` in UTF-16. An index in the decoded string is one code unit of 2 bytes there, so the bytes of a range need no search, and the file stays in its encoding. If a range has half of a surrogate pair, the whole pair is masked, so the file stays valid UTF-16.

A range is right only for the content that was linted. The command reads the files before the lint, and compares them with the files after it. If a file is different, it fails and writes nothing.

The STDIN content is a string, so the command writes the output of the formatter for it.

### Where the content comes from

`mask-result` outputs every file, so it needs the content of every linted text file, not only of the files with messages.
When the formatter is `mask-result`, the engine (`@secretlint/node`) reads each file as a string, lints the string, and keeps it for `getSource`.
The content that the formatter masks is the same string that the rules checked, so the file is never read a second time.

For the STDIN content, `getSource` returns the given string.

### Configuration messages

The engine can add a result for the configuration file to the lint results, to show problems of the configuration.
That result has no content, so the engine does not add it when the formatter is `mask-result`.

## Architecture and sequence diagrams

A diagram is not needed. The formatter is one function that maps the lint results to a text, and the flow around it is the flow of Result output.

## Data model and ER diagrams

The formatter uses `sourceContentType` and the `range` of each message of a lint result, and the content from `getSource`. It adds no data.

## APIs and interfaces

The formatter has the same interface as other formatters: it receives the list of lint results and the formatter options, and returns the output text.
Users choose it with `--format=mask-result`.
A program that calls the formatter through `loadFormatter` must pass `getSource`. Without it, the formatter throws for the first result.

`applyMask(content, messages)` of `@secretlint/core` receives the content of a file and the messages of its lint result, and returns the masked content. It uses only the `range` of each message.
It returns a string for a string, and bytes for bytes. The formatter uses it with a string, and the command uses it with bytes for `--output`, so both mask in the same way.
It is in the core because a mask only needs the content and the lint result. It uses no API of Node.js, so it also works in browsers. `@secretlint/node` exports the same function, so a program that uses the engine does not need another package.

## External service integration

None.

## Data handling

The contents of all linted files are kept in memory as strings until the formatter returns, and are joined to create the output.
The output is written by the command to the standard output or to the file of `--output`. With the same path as the linted file, the file is replaced by the masked content.
With `--output`, the command also keeps the bytes of all linted files in memory until it writes the file.

## Authentication and authorization notes

None. The feature reads and writes the files that the user of the command can read and write.

## Security considerations

The formatter masks the string that the rules checked, as described in [Where the content comes from](#where-the-content-comes-from), so a content that no rule has checked is never output. With `--output`, the command makes sure of it by comparing the files before and after the lint.
The formatter throws before returning any text when one file can not be masked, so a part of the files is never output.

## Deployment notes

None.

## Alternatives considered

### Read files into the shared buffer and decode all of them for `mask-result`

The engine would read files as bytes like for other formatters, and decode every file after its lint.
It was not chosen because `mask-result` needs every content as a string anyway. Reading the file as a string from the start is simpler and has one path for the content.

### Skip binary files instead of throwing an error

The formatter would leave binary files out of the output and mask only the text files, so linting many files with `mask-result` would not fail because of one image.
It was not chosen because `mask-result` is basically used for one file. For one binary file, skipping would return an empty output, and `--output` to the same path would replace the file with an empty file.

### Return the bytes as the output of the engine

The engine would return the masked bytes as `output`, or as another property next to it.
It was not chosen because `output` is a report of the lint, and the content of a file is not. Every caller would have to handle a type that only `mask-result` needs. With the lint results, the caller decides where to apply the mask, as ESLint leaves writing its fixes to the caller.

## Open questions

None.
