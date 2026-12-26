# @secretlint/secretlint-rule-adobe

A rule for detecting [Adobe](https://www.adobe.com/) client secrets in your code.

This rule is built into secretlint (`@secretlint/core`), so you do not need to install a package for it.
This rule is in [@secretlint/secretlint-rule-preset-canary](./preset-canary.md), and is not in [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md) yet.

## Usage

Via `.secretlintrc.json`

```json
{
    "rules": [
        {
            "id": "@secretlint/secretlint-rule-adobe"
        }
    ]
}
```

## MessageIDs

### ADOBE_CLIENT_SECRET

Adobe client secret is detected. The format is `p8e-` followed by 32 characters of `[A-Za-z0-9_-]`.

**NG** examples (`****` is the rest of the token):

```
p8e-****
```

## Options

- `allows: string[]`
    - Allows a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string)

## References

- [Adobe Commerce Docs: Webhooks API](https://github.com/AdobeDocs/commerce-extensibility/blob/05403fa4c8083f71f5d548bcde35b2b0e751f510/src/pages/webhooks/api.md)
