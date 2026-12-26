# @secretlint/secretlint-rule-mergify

A rule for detecting [Mergify](https://mergify.com/) application keys in your code.

This rule is built into secretlint (`@secretlint/core`), so you do not need to install a package for it.
This rule is in [@secretlint/secretlint-rule-preset-canary](./preset-canary.md), and is not in [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md) yet.

## Usage

Via `.secretlintrc.json`

```json
{
    "rules": [
        {
            "id": "@secretlint/secretlint-rule-mergify"
        }
    ]
}
```

## MessageIDs

### MERGIFY_APPLICATION_KEY

Mergify application key is detected. The format is `mergify_application_key_` followed by 40 to 200 characters of `[A-Za-z0-9_-]`, with a digit or more.

**NG** examples (`****` is the rest of the token):

```
mergify_application_key_****
```

## Options

- `allows: string[]`
    - Allows a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string)

## References

- [GitHub: Supported secret scanning patterns](https://docs.github.com/en/code-security/reference/secret-security/supported-secret-scanning-patterns)
