# @secretlint/secretlint-rule-godaddy

A rule for detecting [GoDaddy](https://www.godaddy.com/) personal access tokens in your code.

This rule is built into secretlint (`@secretlint/core`), so you do not need to install a package for it.
This rule is in [@secretlint/secretlint-rule-preset-canary](./preset-canary.md), and is not in [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md) yet.

## Usage

Via `.secretlintrc.json`

```json
{
    "rules": [
        {
            "id": "@secretlint/secretlint-rule-godaddy"
        }
    ]
}
```

## MessageIDs

### GODADDY_PERSONAL_ACCESS_TOKEN

GoDaddy personal access token is detected. The format is `gd_pat_` followed by 43 characters of `[A-Za-z0-9_-]`, `_`, and 8 characters of `[0-9a-f]`.

The API key and secret of the older `sso-key` authentication have no prefix, so this rule does not detect them.

**NG** examples (`****` is the rest of the token):

```
gd_pat_****
```

## Options

- `allows: string[]`
    - Allows a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string)

## References

- [About authentication - GoDaddy](https://developer.godaddy.com/en/docs/api-users/auth)
- [godaddy/cli: rust/src/pat/mod.rs](https://github.com/godaddy/cli/blob/1ebf6966dbdaed13e989c13d195a843d8c2df688/rust/src/pat/mod.rs)
