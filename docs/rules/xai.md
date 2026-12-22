# @secretlint/secretlint-rule-xai

A rule for detecting [xAI](https://x.ai/) API keys in your code.

This rule is built into secretlint (`@secretlint/core`), so you do not need to install a package for it.
This rule is in [@secretlint/secretlint-rule-preset-canary](./preset-canary.md), and is not in [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md) yet.

## Usage

Via `.secretlintrc.json`

```json
{
    "rules": [
        {
            "id": "@secretlint/secretlint-rule-xai"
        }
    ]
}
```

## MessageIDs

### XAI_API_KEY

xAI API key is detected. The key is `xai-` followed by 80 characters of `[A-Za-z0-9]`.

**NG** examples:

```
xai-00000000000000000000000000000000000000000000000000000000000000000000000000000000
```

## Options

- `allows: string[]`
    - Allows a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string)

## References

- [xAI: sanitizer of secrets in Grok Build](https://github.com/xai-org/grok-build/blob/main/crates/codegen/xai-grok-secrets/src/sanitizer.rs)
- [GitHub Docs: Supported secret scanning patterns](https://docs.github.com/en/code-security/secret-scanning/introduction/supported-secret-scanning-patterns)
