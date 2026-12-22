# @secretlint/secretlint-rule-together

A rule for detecting [Together AI](https://www.together.ai/) API keys in your code.

This rule is built into secretlint (`@secretlint/core`), so you do not need to install a package for it.
This rule is in [@secretlint/secretlint-rule-preset-canary](./preset-canary.md), and is not in [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md) yet.

## Usage

Via `.secretlintrc.json`

```json
{
    "rules": [
        {
            "id": "@secretlint/secretlint-rule-together"
        }
    ]
}
```

## MessageIDs

### TOGETHER_API_KEY

Together AI API key is detected. The key is `tgo_v1_` (organization) or `tgp_v1_` (project) followed by 43 characters of `[A-Za-z0-9_-]`.

**NG** examples:

```
tgp_v1_0000000000000000000000000000000000000000000
```

## Options

- `allows: string[]`
    - Allows a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string)

## References

- [Together AI Docs: API keys](https://docs.together.ai/docs/api-keys-authentication)
