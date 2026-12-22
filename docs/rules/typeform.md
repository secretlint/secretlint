# @secretlint/secretlint-rule-typeform

A rule for detecting [Typeform](https://www.typeform.com/) personal access tokens in your code.

This rule is built into secretlint (`@secretlint/core`), so you do not need to install a package for it.
This rule is in [@secretlint/secretlint-rule-preset-canary](./preset-canary.md), and is not in [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md) yet.

## Usage

Via `.secretlintrc.json`

```json
{
    "rules": [
        {
            "id": "@secretlint/secretlint-rule-typeform"
        }
    ]
}
```

## MessageIDs

### TYPEFORM_PERSONAL_ACCESS_TOKEN

Typeform personal access token is detected. The token is `tfp_` followed by 40 to 60 characters of `[A-Za-z0-9_-]`.

**NG** examples:

```
tfp_0000000000000000000000000000000000000000
```

## Options

- `allows: string[]`
    - Allows a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string)

## References

- [Typeform: Personal access tokens](https://www.typeform.com/developers/get-started/personal-access-token/)
