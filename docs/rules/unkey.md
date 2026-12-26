# @secretlint/secretlint-rule-unkey

A rule for detecting [Unkey](https://www.unkey.com/) root keys in your code.

This rule is built into secretlint (`@secretlint/core`), so you do not need to install a package for it.
This rule is in [@secretlint/secretlint-rule-preset-canary](./preset-canary.md), and is not in [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md) yet.

## Usage

Via `.secretlintrc.json`

```json
{
    "rules": [
        {
            "id": "@secretlint/secretlint-rule-unkey"
        }
    ]
}
```

## MessageIDs

### UNKEY_ROOT_KEY

Unkey root key is detected. The format is `unkey_` followed by 20 to 32 alphanumeric characters.

**NG** examples (`****` is the rest of the token):

```
unkey_****
```

## Options

- `allows: string[]`
    - Allows a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string)

## References

- [GitHub: Supported secret scanning patterns](https://docs.github.com/en/code-security/reference/secret-security/supported-secret-scanning-patterns)
