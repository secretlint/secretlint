# @secretlint/secretlint-rule-thunderstore

A rule for detecting [Thunderstore](https://thunderstore.io/) service account tokens in your code.

This rule is built into secretlint (`@secretlint/core`), so you do not need to install a package for it.
This rule is in [@secretlint/secretlint-rule-preset-canary](./preset-canary.md), and is not in [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md) yet.

## Usage

Via `.secretlintrc.json`

```json
{
    "rules": [
        {
            "id": "@secretlint/secretlint-rule-thunderstore"
        }
    ]
}
```

## MessageIDs

### THUNDERSTORE_API_TOKEN

Thunderstore service account token is detected. The format is `tss_` followed by 36 alphanumeric characters. The last 6 characters are a checksum.

**NG** examples (`****` is the rest of the token):

```
tss_****
```

## Options

- `allows: string[]`
    - Allows a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string)

## References

- [Thunderstore: generator of the tokens](https://github.com/thunderstore-io/Thunderstore/blob/19c0473b4bfe34625700ced42c05a7e060375cba/django/thunderstore/account/tokens.py)
