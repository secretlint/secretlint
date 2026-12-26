# @secretlint/secretlint-rule-xendit

A rule for detecting [Xendit](https://www.xendit.co/) secret API keys in your code.

This rule is built into secretlint (`@secretlint/core`), so you do not need to install a package for it.
This rule is in [@secretlint/secretlint-rule-preset-canary](./preset-canary.md), and is not in [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md) yet.

## Usage

Via `.secretlintrc.json`

```json
{
    "rules": [
        {
            "id": "@secretlint/secretlint-rule-xendit"
        }
    ]
}
```

## MessageIDs

### XENDIT_SECRET_API_KEY

Xendit secret API key is detected. The format is `xnd_production_` followed by 30 to 72 characters of Base64.

**NG** examples (`****` is the rest of the token):

```
xnd_production_****
```

## Options

- `allows: string[]`
    - Allows a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string)

## References

- [xendit/xendit-api-key-scanner-action: the pattern](https://github.com/xendit/xendit-api-key-scanner-action/blob/62456ad3ec59f72626cf16f2788ad9147f31a1bd/src/detect.js)
- [Xendit Docs: API keys](https://docs.xendit.co/docs/api-keys)
