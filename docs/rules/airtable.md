# @secretlint/secretlint-rule-airtable

A rule for detecting [Airtable](https://airtable.com/) personal access tokens in your code.

This rule is built into secretlint (`@secretlint/core`), so you do not need to install a package for it.
This rule is in [@secretlint/secretlint-rule-preset-canary](./preset-canary.md), and is not in [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md) yet.

## Usage

Via `.secretlintrc.json`

```json
{
    "rules": [
        {
            "id": "@secretlint/secretlint-rule-airtable"
        }
    ]
}
```

## MessageIDs

### AIRTABLE_PERSONAL_ACCESS_TOKEN

Airtable personal access token is detected. The format is `pat` and 14 alphanumeric characters, `.`, and 64 lowercase hexadecimal characters.

**NG** examples (`****` is the rest of the token):

```
pat****.****
```

## Options

- `allows: string[]`
    - Allows a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string)

## References

- [Airtable: Personal access tokens](https://airtable.com/developers/web/guides/personal-access-tokens)
- [GitHub: Supported secret scanning patterns](https://docs.github.com/en/code-security/reference/secret-security/supported-secret-scanning-patterns)
