# @secretlint/secretlint-rule-langsmith

A rule for detecting [LangSmith](https://www.langchain.com/langsmith) API keys in your code.

This rule is built into secretlint (`@secretlint/core`), so you do not need to install a package for it.
This rule is in [@secretlint/secretlint-rule-preset-canary](./preset-canary.md), and is not in [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md) yet.

## Usage

Via `.secretlintrc.json`

```json
{
    "rules": [
        {
            "id": "@secretlint/secretlint-rule-langsmith"
        }
    ]
}
```

## MessageIDs

### LANGSMITH_API_KEY

LangSmith API key is detected. The key is `lsv2_pt_` (personal access token) or `lsv2_sk_` (service key), 32 hexadecimal characters, `_`, and 10 hexadecimal characters.

**NG** examples:

```
lsv2_pt_00000000000000000000000000000000_0000000000
```

## Options

- `allows: string[]`
    - Allows a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string)

## References

- [LangSmith Docs: Administration overview](https://docs.langchain.com/langsmith/administration-overview)
