# @secretlint/secretlint-rule-perplexity

A rule for detecting [Perplexity](https://www.perplexity.ai/) API keys in your code.

This rule is built into secretlint (`@secretlint/core`), so you do not need to install a package for it.
This rule is in [@secretlint/secretlint-rule-preset-canary](./preset-canary.md), and is not in [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md) yet.

## Usage

Via `.secretlintrc.json`

```json
{
    "rules": [
        {
            "id": "@secretlint/secretlint-rule-perplexity"
        }
    ]
}
```

## MessageIDs

### PERPLEXITY_API_KEY

Perplexity API key is detected. The key is `pplx-` followed by 48 characters of `[A-Za-z0-9]`.

**NG** examples:

```
pplx-000000000000000000000000000000000000000000000000
```

## Options

- `allows: string[]`
    - Allows a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string)

## References

- [GitHub Docs: Supported secret scanning patterns](https://docs.github.com/en/code-security/secret-scanning/introduction/supported-secret-scanning-patterns)
