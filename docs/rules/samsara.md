# @secretlint/secretlint-rule-samsara

A rule for detecting [Samsara](https://www.samsara.com/) API tokens in your code.

This rule is built into secretlint (`@secretlint/core`), so you do not need to install a package for it.
This rule is in [@secretlint/secretlint-rule-preset-canary](./preset-canary.md), and is not in [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md) yet.

## Usage

Via `.secretlintrc.json`

```json
{
    "rules": [
        {
            "id": "@secretlint/secretlint-rule-samsara"
        }
    ]
}
```

## MessageIDs

### SAMSARA_API_TOKEN

Samsara API token is detected. The format is `samsara_api_` followed by 26 to 32 alphanumeric characters.

**NG** examples (`****` is the rest of the token):

```
samsara_api_****
```

## Options

- `allows: string[]`
    - Allows a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string)

## References

- [GitHub: Supported secret scanning patterns](https://docs.github.com/en/code-security/reference/secret-security/supported-secret-scanning-patterns)
