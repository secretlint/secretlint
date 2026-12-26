# @secretlint/secretlint-rule-packagist

A rule for detecting [Private Packagist](https://packagist.com/) API secrets in your code.

This rule is built into secretlint (`@secretlint/core`), so you do not need to install a package for it.
This rule is in [@secretlint/secretlint-rule-preset-canary](./preset-canary.md), and is not in [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md) yet.

## Usage

Via `.secretlintrc.json`

```json
{
    "rules": [
        {
            "id": "@secretlint/secretlint-rule-packagist"
        }
    ]
}
```

## MessageIDs

### PRIVATE_PACKAGIST_API_SECRET

Private Packagist API secret is detected. The format is `packagist_acs_` followed by 64 to 96 lowercase hexadecimal characters.

**NG** examples (`****` is the rest of the token):

```
packagist_acs_****
```

## Options

- `allows: string[]`
    - Allows a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string)

## References

- [Private Packagist Docs: API authentication](https://packagist.com/docs/api/api-authentication)
