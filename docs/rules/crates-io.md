# @secretlint/secretlint-rule-crates-io

A rule for detecting [crates.io](https://crates.io/) API tokens in your code.

This rule is built into secretlint (`@secretlint/core`), so you do not need to install a package for it.
This rule is in [@secretlint/secretlint-rule-preset-canary](./preset-canary.md), and is not in [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md) yet.

## Usage

Via `.secretlintrc.json`

```json
{
    "rules": [
        {
            "id": "@secretlint/secretlint-rule-crates-io"
        }
    ]
}
```

## MessageIDs

### CRATES_IO_API_TOKEN

crates.io API token is detected. The token is `cio` followed by 32 characters of `[A-Za-z0-9]`.

**NG** examples (`****` is the rest of the token):

```
cio****
```

## Options

- `allows: string[]`
    - Allows a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string)

## References

- [crates.io: generator of the tokens](https://github.com/rust-lang/crates.io/blob/main/crates/crates_io_database/src/utils/token.rs)
