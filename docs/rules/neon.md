# @secretlint/secretlint-rule-neon

A rule for detecting [Neon](https://neon.com/) API keys in your code.

This rule is built into secretlint (`@secretlint/core`), so you do not need to install a package for it.
This rule is in [@secretlint/secretlint-rule-preset-canary](./preset-canary.md), and is not in [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md) yet.

## Usage

Via `.secretlintrc.json`

```json
{
    "rules": [
        {
            "id": "@secretlint/secretlint-rule-neon"
        }
    ]
}
```

## MessageIDs

### NEON_API_KEY

Neon API key is detected. The key is `napi_` followed by 64 characters of `[a-z0-9]`.

**NG** examples:

```
napi_0000000000000000000000000000000000000000000000000000000000000000
```

## Options

- `allows: string[]`
    - Allows a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string)

## References

- [Neon Docs: Manage API keys](https://neon.com/docs/manage/api-keys)
