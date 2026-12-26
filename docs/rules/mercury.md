# @secretlint/secretlint-rule-mercury

A rule for detecting [Mercury](https://mercury.com/) API tokens in your code.

This rule is built into secretlint (`@secretlint/core`), so you do not need to install a package for it.
This rule is in [@secretlint/secretlint-rule-preset-canary](./preset-canary.md), and is not in [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md) yet.

## Usage

Via `.secretlintrc.json`

```json
{
    "rules": [
        {
            "id": "@secretlint/secretlint-rule-mercury"
        }
    ]
}
```

## MessageIDs

### MERCURY_API_TOKEN

Mercury API token is detected. The format is `mercury_production_` followed by a type of the token, `_`, 40 to 50 alphanumeric characters, and `_yrucrem`.

**NG** examples (`****` is the rest of the token):

```
mercury_production_****
```

## Options

- `allows: string[]`
    - Allows a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string)

## References

- [Mercury Docs: Getting started](https://docs.mercury.com/docs/getting-started)
