# @secretlint/secretlint-rule-zuplo

A rule for detecting [Zuplo](https://zuplo.com/) API keys in your code.

This rule is built into secretlint (`@secretlint/core`), so you do not need to install a package for it.
This rule is in [@secretlint/secretlint-rule-preset-canary](./preset-canary.md), and is not in [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md) yet.

## Usage

Via `.secretlintrc.json`

```json
{
    "rules": [
        {
            "id": "@secretlint/secretlint-rule-zuplo"
        }
    ]
}
```

## MessageIDs

### ZUPLO_API_KEY

Zuplo API key is detected. The format is `zpka_` followed by 32 characters of `[a-z0-9]`, `_`, and a checksum of 8 lowercase hexadecimal characters.

**NG** examples (`****` is the rest of the token):

```
zpka_****
```

## Options

- `allows: string[]`
    - Allows a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string)

## References

- [Zuplo: API key management](https://zuplo.com/api-key-management.md)
