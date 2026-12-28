# @secretlint/secretlint-rule-baseten

A rule for detecting [Baseten](https://www.baseten.co/) API keys in your code.

This rule is built into secretlint (`@secretlint/core`), so you do not need to install a package for it.
This rule is in [@secretlint/secretlint-rule-preset-canary](./preset-canary.md), and is not in [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md) yet.

## Usage

Via `.secretlintrc.json`

```json
{
    "rules": [
        {
            "id": "@secretlint/secretlint-rule-baseten"
        }
    ]
}
```

## MessageIDs

### BASETEN_API_KEY

Baseten API key is detected. The format is `b10_` followed by 8 alphanumeric characters, `.`, and 32 alphanumeric characters.

The keys created before Baseten introduced the prefix in 2026 do not have it, so this rule does not detect them.

**NG** examples (`****` is the rest of the token):

```
b10_****
```

## Options

- `allows: string[]`
    - Allows a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string)

## References

- [API keys - Baseten](https://docs.baseten.co/organization/api-keys)
- [Upcoming change to Baseten API key format](https://www.baseten.co/resources/changelog/upcoming-change-to-baseten-api-key-format/)
