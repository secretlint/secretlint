# @secretlint/secretlint-rule-frame-io

A rule for detecting [Frame.io](https://frame.io/) API tokens in your code.

This rule is built into secretlint (`@secretlint/core`), so you do not need to install a package for it.
This rule is in [@secretlint/secretlint-rule-preset-canary](./preset-canary.md), and is not in [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md) yet.

## Usage

Via `.secretlintrc.json`

```json
{
    "rules": [
        {
            "id": "@secretlint/secretlint-rule-frame-io"
        }
    ]
}
```

## MessageIDs

### FRAME_IO_API_TOKEN

Frame.io API token is detected. The format is `fio-u-` followed by 64 characters of `[A-Za-z0-9_=-]`.

**NG** examples (`****` is the rest of the token):

```
fio-u-****
```

## Options

- `allows: string[]`
    - Allows a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string)

## References

- [Frameio/python-frameio-client: README](https://github.com/Frameio/python-frameio-client/blob/5255b3639c8fd32f5fb5c2d4eafee2b6001e9206/README.md)
