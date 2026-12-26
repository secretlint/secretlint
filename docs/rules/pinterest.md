# @secretlint/secretlint-rule-pinterest

A rule for detecting [Pinterest](https://developers.pinterest.com/) access tokens in your code.

This rule is built into secretlint (`@secretlint/core`), so you do not need to install a package for it.
This rule is in [@secretlint/secretlint-rule-preset-canary](./preset-canary.md), and is not in [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md) yet.

## Usage

Via `.secretlintrc.json`

```json
{
    "rules": [
        {
            "id": "@secretlint/secretlint-rule-pinterest"
        }
    ]
}
```

## MessageIDs

### PINTEREST_ACCESS_TOKEN

Pinterest access token is detected. The format is `pina_` followed by 20 to 200 characters of `[A-Za-z0-9_-]`, with a digit or more.

**NG** examples (`****` is the rest of the token):

```
pina_****
```

## Options

- `allows: string[]`
    - Allows a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string)

## References

- [pinterest/api-quickstart: a test of the access token](https://github.com/pinterest/api-quickstart/blob/592b4bacd85e5bb483bef2e2145aa841ae37ac5a/python/tests/src/test_access_token.py)
