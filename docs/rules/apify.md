# @secretlint/secretlint-rule-apify

A rule for detecting [Apify](https://apify.com/) API tokens in your code.

This rule is built into secretlint (`@secretlint/core`), so you do not need to install a package for it.
This rule is in [@secretlint/secretlint-rule-preset-canary](./preset-canary.md), and is not in [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md) yet.

## Usage

Via `.secretlintrc.json`

```json
{
    "rules": [
        {
            "id": "@secretlint/secretlint-rule-apify"
        }
    ]
}
```

## MessageIDs

### APIFY_API_TOKEN

Apify API token is detected. The format is `apify_api_` followed by 36 alphanumeric characters.

**NG** examples (`****` is the rest of the token):

```
apify_api_****
```

## Options

- `allows: string[]`
    - Allows a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string)

## References

- [apify/apify-mcp-server: mask of the tokens](https://github.com/apify/apify-mcp-server/blob/f55e411d1496efe60e01338866b402d18da352ab/src/utils/access_key_token_mask.ts)
- [Apify Docs: API integration](https://docs.apify.com/platform/integrations/api)
