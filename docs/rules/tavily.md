# @secretlint/secretlint-rule-tavily

A rule for detecting [Tavily](https://www.tavily.com/) API keys in your code.

This rule is built into secretlint (`@secretlint/core`), so you do not need to install a package for it.
This rule is in [@secretlint/secretlint-rule-preset-canary](./preset-canary.md), and is not in [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md) yet.

## Usage

Via `.secretlintrc.json`

```json
{
    "rules": [
        {
            "id": "@secretlint/secretlint-rule-tavily"
        }
    ]
}
```

## MessageIDs

### TAVILY_API_KEY

Tavily API key is detected. The key is `tvly-`, an optional `dev-` or `prod-`, and 32 characters, or 5 to 6 characters, `-`, and 42 characters.

**NG** examples (`****` is the rest of the token):

```
tvly-dev-****
```

## Options

- `allows: string[]`
    - Allows a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string)

## References

- [Tavily Docs: Quickstart](https://docs.tavily.com/documentation/quickstart)
- [GitHub Docs: Supported secret scanning patterns](https://docs.github.com/en/code-security/secret-scanning/introduction/supported-secret-scanning-patterns)
