# @secretlint/secretlint-rule-defined-networking

A rule for detecting [Defined Networking](https://www.defined.net/) API keys in your code.

This rule is built into secretlint (`@secretlint/core`), so you do not need to install a package for it.
This rule is in [@secretlint/secretlint-rule-preset-canary](./preset-canary.md), and is not in [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md) yet.

## Usage

Via `.secretlintrc.json`

```json
{
    "rules": [
        {
            "id": "@secretlint/secretlint-rule-defined-networking"
        }
    ]
}
```

## MessageIDs

### DEFINED_NETWORKING_API_KEY

Defined Networking API key is detected. The format is `dnkey-` followed by an ID of 26 characters, `-`, and 52 characters of `[A-Z0-9]`.

**NG** examples (`****` is the rest of the token):

```
dnkey-****
```

## Options

- `allows: string[]`
    - Allows a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string)

## References

- [GitHub: Supported secret scanning patterns](https://docs.github.com/en/code-security/reference/secret-security/supported-secret-scanning-patterns)
