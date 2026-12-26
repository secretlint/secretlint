# @secretlint/secretlint-rule-easypost

A rule for detecting [EasyPost](https://www.easypost.com/) API keys in your code.

This rule is built into secretlint (`@secretlint/core`), so you do not need to install a package for it.
This rule is in [@secretlint/secretlint-rule-preset-canary](./preset-canary.md), and is not in [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md) yet.

## Usage

Via `.secretlintrc.json`

```json
{
    "rules": [
        {
            "id": "@secretlint/secretlint-rule-easypost"
        }
    ]
}
```

## MessageIDs

### EASYPOST_API_KEY

EasyPost API key is detected. The format is `EZAK` (production) or `EZTK` (test) followed by 54 alphanumeric characters.

**NG** examples (`****` is the rest of the token):

```
EZAK****
EZTK****
```

## Options

- `allows: string[]`
    - Allows a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string)

## References

- [GitHub: Supported secret scanning patterns](https://docs.github.com/en/code-security/reference/secret-security/supported-secret-scanning-patterns)
