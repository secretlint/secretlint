# @secretlint/secretlint-rule-gitbook

A rule for detecting [GitBook](https://www.gitbook.com/) API tokens in your code.

This rule is built into secretlint (`@secretlint/core`), so you do not need to install a package for it.
This rule is in [@secretlint/secretlint-rule-preset-canary](./preset-canary.md), and is not in [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md) yet.

## Usage

Via `.secretlintrc.json`

```json
{
    "rules": [
        {
            "id": "@secretlint/secretlint-rule-gitbook"
        }
    ]
}
```

## MessageIDs

### GITBOOK_API_TOKEN

GitBook API token is detected. The format is `gb_api_` followed by 20 or more alphanumeric characters.

**NG** examples (`****` is the rest of the token):

```
gb_api_****
```

## Options

- `allows: string[]`
    - Allows a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string)

## References

- [GitbookIO/public-docs: the check for secrets](https://github.com/GitbookIO/public-docs/blob/cb1d39f00418e2212273144aabb1ed29552f6861/vale/styles/GitBook/Secrets.yml)
- [GitBook Docs: Authentication](https://gitbook.com/docs/developers/gitbook-api/authentication)
