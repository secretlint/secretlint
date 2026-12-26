# @secretlint/secretlint-rule-nylas

A rule for detecting [Nylas](https://www.nylas.com/) API keys in your code.

This rule is built into secretlint (`@secretlint/core`), so you do not need to install a package for it.
This rule is in [@secretlint/secretlint-rule-preset-canary](./preset-canary.md), and is not in [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md) yet.

## Usage

Via `.secretlintrc.json`

```json
{
    "rules": [
        {
            "id": "@secretlint/secretlint-rule-nylas"
        }
    ]
}
```

## MessageIDs

### NYLAS_API_KEY

Nylas API key is detected. The format is `nyk_` followed by 67 to 70 characters of `[A-Za-z0-9_-]`.

**NG** examples (`****` is the rest of the token):

```
nyk_****
```

## Options

- `allows: string[]`
    - Allows a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string)

## References

- [Nylas Docs](https://developer.nylas.com/llms-full.txt)
