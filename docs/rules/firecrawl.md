# @secretlint/secretlint-rule-firecrawl

A rule for detecting [Firecrawl](https://www.firecrawl.dev/) API keys in your code.

This rule is built into secretlint (`@secretlint/core`), so you do not need to install a package for it.
This rule is in [@secretlint/secretlint-rule-preset-canary](./preset-canary.md), and is not in [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md) yet.

## Usage

Via `.secretlintrc.json`

```json
{
    "rules": [
        {
            "id": "@secretlint/secretlint-rule-firecrawl"
        }
    ]
}
```

## MessageIDs

### FIRECRAWL_API_KEY

Firecrawl API key is detected. The key is `fc-` followed by 32 hexadecimal characters.

**NG** examples (`****` is the rest of the token):

```
fc-****
```

## Options

- `allows: string[]`
    - Allows a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string)

## References

- [Firecrawl Docs: Introduction](https://docs.firecrawl.dev/introduction)
