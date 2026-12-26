# @secretlint/secretlint-rule-netlify

A rule for detecting [Netlify](https://www.netlify.com/) access tokens in your code.

This rule is built into secretlint (`@secretlint/core`), so you do not need to install a package for it.
This rule is in [@secretlint/secretlint-rule-preset-canary](./preset-canary.md), and is not in [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md) yet.

## Usage

Via `.secretlintrc.json`

```json
{
    "rules": [
        {
            "id": "@secretlint/secretlint-rule-netlify"
        }
    ]
}
```

## MessageIDs

### NETLIFY_ACCESS_TOKEN

Netlify access token is detected. The token is `nfp_`, `nfc_`, `nfo_`, `nfu_`, or `nfb_` followed by 36 characters of `[A-Za-z0-9]`.

**NG** examples (`****` is the rest of the token):

```
nfp_****
```

## Options

- `allows: string[]`
    - Allows a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string)

## References

- [Netlify Docs: Get started with the API](https://docs.netlify.com/api-and-cli-guides/api-guides/get-started-with-api/)
