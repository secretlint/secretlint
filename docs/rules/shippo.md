# @secretlint/secretlint-rule-shippo

A rule for detecting [Shippo](https://goshippo.com/) API keys in your code.

This rule is built into secretlint (`@secretlint/core`), so you do not need to install a package for it.
This rule is in [@secretlint/secretlint-rule-preset-canary](./preset-canary.md), and is not in [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md) yet.

## Usage

Via `.secretlintrc.json`

```json
{
    "rules": [
        {
            "id": "@secretlint/secretlint-rule-shippo"
        }
    ]
}
```

## MessageIDs

### SHIPPO_API_KEY

Shippo API key is detected. The key is `shippo_live_` or `shippo_test_` followed by 40 hexadecimal characters.

**NG** examples:

```
shippo_live_0000000000000000000000000000000000000000
```

## Options

- `allows: string[]`
    - Allows a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string)

## References

- [Shippo: Authentication](https://docs.goshippo.com/docs/guides_general/authentication/)
- [GitHub Docs: Supported secret scanning patterns](https://docs.github.com/en/code-security/secret-scanning/introduction/supported-secret-scanning-patterns)
