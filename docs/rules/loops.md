# @secretlint/secretlint-rule-loops

A rule for detecting [Loops](https://loops.so/) API keys in your code.

This rule is built into secretlint (`@secretlint/core`), so you do not need to install a package for it.
This rule is in [@secretlint/secretlint-rule-preset-canary](./preset-canary.md), and is not in [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md) yet.

## Usage

Via `.secretlintrc.json`

```json
{
    "rules": [
        {
            "id": "@secretlint/secretlint-rule-loops"
        }
    ]
}
```

## MessageIDs

### LOOPS_API_KEY

Loops API key is detected. The format is `loops_ak_` followed by 48 alphanumeric characters, `_`, and 6 alphanumeric characters.

**NG** examples (`****` is the rest of the token):

```
loops_ak_****
```

## Options

- `allows: string[]`
    - Allows a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string)

## References

- [Loops Docs: API](https://loops.so/docs/api-reference/intro)
