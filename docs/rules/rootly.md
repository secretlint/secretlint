# @secretlint/secretlint-rule-rootly

A rule for detecting [Rootly](https://rootly.com/) API keys in your code.

This rule is built into secretlint (`@secretlint/core`), so you do not need to install a package for it.
This rule is in [@secretlint/secretlint-rule-preset-canary](./preset-canary.md), and is not in [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md) yet.

## Usage

Via `.secretlintrc.json`

```json
{
    "rules": [
        {
            "id": "@secretlint/secretlint-rule-rootly"
        }
    ]
}
```

## MessageIDs

### ROOTLY_API_KEY

Rootly API key is detected. The format is `rootly_` followed by 64 lowercase hexadecimal characters.

**NG** examples (`****` is the rest of the token):

```
rootly_****
```

## Options

- `allows: string[]`
    - Allows a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string)

## References

- [rootlyhq/rootly-mcp-server: check of the token](https://github.com/rootlyhq/rootly-mcp-server/blob/ce21c9391aa95c84e2f58beac5cf481d2d0c6e6c/src/rootly_mcp_server/utils.py)
