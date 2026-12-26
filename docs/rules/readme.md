# @secretlint/secretlint-rule-readme

A rule for detecting [ReadMe](https://readme.com/) API keys in your code.

This rule is built into secretlint (`@secretlint/core`), so you do not need to install a package for it.
This rule is in [@secretlint/secretlint-rule-preset-canary](./preset-canary.md), and is not in [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md) yet.

## Usage

Via `.secretlintrc.json`

```json
{
    "rules": [
        {
            "id": "@secretlint/secretlint-rule-readme"
        }
    ]
}
```

## MessageIDs

### README_API_KEY

ReadMe API key is detected. The format is `rdme_` followed by 70 characters of `[a-z0-9]`.

**NG** examples (`****` is the rest of the token):

```
rdme_****
```

## Options

- `allows: string[]`
    - Allows a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string)

## References

- [ReadMe Docs: Create an API key](https://docs.readme.com/main/reference/createapikey.md)
