# @secretlint/secretlint-rule-duffel

A rule for detecting [Duffel](https://duffel.com/) access tokens in your code.

This rule is built into secretlint (`@secretlint/core`), so you do not need to install a package for it.
This rule is in [@secretlint/secretlint-rule-preset-canary](./preset-canary.md), and is not in [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md) yet.

## Usage

Via `.secretlintrc.json`

```json
{
    "rules": [
        {
            "id": "@secretlint/secretlint-rule-duffel"
        }
    ]
}
```

## MessageIDs

### DUFFEL_ACCESS_TOKEN

Duffel access token is detected. The format is `duffel_live_` or `duffel_test_` followed by 43 characters of `[A-Za-z0-9_-]`.

**NG** examples (`****` is the rest of the token):

```
duffel_live_****
duffel_test_****
```

## Options

- `allows: string[]`
    - Allows a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string)

## References

- [Duffel Docs: Test mode](https://duffel.com/docs/api/overview/test-mode)
