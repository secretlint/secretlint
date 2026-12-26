# @secretlint/secretlint-rule-labelbox

A rule for detecting [Labelbox](https://labelbox.com/) API keys in your code.

This rule is built into secretlint (`@secretlint/core`), so you do not need to install a package for it.
This rule is in [@secretlint/secretlint-rule-preset-canary](./preset-canary.md), and is not in [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md) yet.

## Usage

Via `.secretlintrc.json`

```json
{
    "rules": [
        {
            "id": "@secretlint/secretlint-rule-labelbox"
        }
    ]
}
```

## MessageIDs

### LABELBOX_API_KEY

Labelbox API key is detected. The format is `lbx_` followed by 43 characters of `[A-Za-z0-9_-]`.

**NG** examples (`****` is the rest of the token):

```
lbx_****
```

## Options

- `allows: string[]`
    - Allows a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string)

## References

- [Labelbox/labelbox-python: CHANGELOG](https://github.com/Labelbox/labelbox-python/blob/3a96185e4e5a86e243722a1dfe6b801632ca0cda/libs/labelbox/CHANGELOG.md)
