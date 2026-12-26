# @secretlint/secretlint-rule-daytona

A rule for detecting [Daytona](https://www.daytona.io/) API keys in your code.

This rule is built into secretlint (`@secretlint/core`), so you do not need to install a package for it.
This rule is in [@secretlint/secretlint-rule-preset-canary](./preset-canary.md), and is not in [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md) yet.

## Usage

Via `.secretlintrc.json`

```json
{
    "rules": [
        {
            "id": "@secretlint/secretlint-rule-daytona"
        }
    ]
}
```

## MessageIDs

### DAYTONA_API_KEY

Daytona API key is detected. The format is `dtn_` followed by 64 lowercase hexadecimal characters.

**NG** examples (`****` is the rest of the token):

```
dtn_****
```

## Options

- `allows: string[]`
    - Allows a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string)

## References

- [Daytona Docs](https://www.daytona.io/docs/llms-full.txt)
