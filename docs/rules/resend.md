# @secretlint/secretlint-rule-resend

A rule for detecting [Resend](https://resend.com/) API keys in your code.

This rule is built into secretlint (`@secretlint/core`), so you do not need to install a package for it.
This rule is in [@secretlint/secretlint-rule-preset-canary](./preset-canary.md), and is not in [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md) yet.

## Usage

Via `.secretlintrc.json`

```json
{
    "rules": [
        {
            "id": "@secretlint/secretlint-rule-resend"
        }
    ]
}
```

## MessageIDs

### RESEND_API_KEY

Resend API key is detected. The key is `re_`, 8 characters, `_`, and 24 characters of `[A-Za-z0-9]`.

**NG** examples (`****` is the rest of the token):

```
re_****_****
```

## Options

- `allows: string[]`
    - Allows a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string)

## References

- [Resend Docs: Send emails with Node.js](https://resend.com/docs/send-with-nodejs)
- [Resend Node.js SDK: tests of API keys](https://github.com/resend/resend-node/blob/main/src/api-keys/api-keys.spec.ts)
