# @secretlint/secretlint-rule-openrouter

A rule for detecting [OpenRouter](https://openrouter.ai/) API keys in your code.

This rule is built into secretlint (`@secretlint/core`), so you do not need to install a package for it.
This rule is in [@secretlint/secretlint-rule-preset-canary](./preset-canary.md), and is not in [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md) yet.

## Usage

Via `.secretlintrc.json`

```json
{
    "rules": [
        {
            "id": "@secretlint/secretlint-rule-openrouter"
        }
    ]
}
```

## MessageIDs

### OPENROUTER_API_KEY

OpenRouter API key is detected. The key is `sk-or-v1-` followed by 64 lowercase hexadecimal characters.

**NG** examples:

```
sk-or-v1-0000000000000000000000000000000000000000000000000000000000000000
```

## Options

- `allows: string[]`
    - Allows a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string)

## References

- [OpenRouter Docs: Authentication](https://openrouter.ai/docs/api-reference/authentication)
