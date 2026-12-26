# @secretlint/secretlint-rule-runpod

A rule for detecting [Runpod](https://www.runpod.io/) API keys in your code.

This rule is built into secretlint (`@secretlint/core`), so you do not need to install a package for it.
This rule is in [@secretlint/secretlint-rule-preset-canary](./preset-canary.md), and is not in [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md) yet.

## Usage

Via `.secretlintrc.json`

```json
{
    "rules": [
        {
            "id": "@secretlint/secretlint-rule-runpod"
        }
    ]
}
```

## MessageIDs

### RUNPOD_API_KEY

Runpod API key is detected. The format is `rpa_` followed by 40 characters of `[A-Z0-9]` and 6 alphanumeric characters.

**NG** examples (`****` is the rest of the token):

```
rpa_****
```

## Options

- `allows: string[]`
    - Allows a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string)

## References

- [Runpod Docs: API keys](https://docs.runpod.io/get-started/api-keys)
- [GitHub: Supported secret scanning patterns](https://docs.github.com/en/code-security/reference/secret-security/supported-secret-scanning-patterns)
