# @secretlint/secretlint-rule-devcycle

A rule for detecting [DevCycle](https://www.devcycle.com/) server SDK keys in your code.

This rule is built into secretlint (`@secretlint/core`), so you do not need to install a package for it.
This rule is in [@secretlint/secretlint-rule-preset-canary](./preset-canary.md), and is not in [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md) yet.

## Usage

Via `.secretlintrc.json`

```json
{
    "rules": [
        {
            "id": "@secretlint/secretlint-rule-devcycle"
        }
    ]
}
```

## MessageIDs

### DEVCYCLE_SERVER_SDK_KEY

DevCycle server SDK key is detected. The format is `dvc_server_` followed by 20 to 80 characters of `[A-Za-z0-9_-]`, with a digit or more.

**NG** examples (`****` is the rest of the token):

```
dvc_server_****
```

## Options

- `allows: string[]`
    - Allows a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string)

## References

- [DevCycle Docs](https://docs.devcycle.com/llms-full.txt)
