# @secretlint/secretlint-rule-pinecone

A rule for detecting [Pinecone](https://www.pinecone.io/) API keys in your code.

This rule is built into secretlint (`@secretlint/core`), so you do not need to install a package for it.
This rule is in [@secretlint/secretlint-rule-preset-canary](./preset-canary.md), and is not in [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md) yet.

## Usage

Via `.secretlintrc.json`

```json
{
    "rules": [
        {
            "id": "@secretlint/secretlint-rule-pinecone"
        }
    ]
}
```

## MessageIDs

### PINECONE_API_KEY

Pinecone API key is detected. The format is `pcsk_` followed by a key ID, `_`, and 62 or 63 alphanumeric characters.

**NG** examples (`****` is the rest of the token):

```
pcsk_****
```

## Options

- `allows: string[]`
    - Allows a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string)

## References

- [Pinecone Docs: API keys](https://docs.pinecone.io/guides/projects/manage-api-keys)
- [GitHub: Supported secret scanning patterns](https://docs.github.com/en/code-security/reference/secret-security/supported-secret-scanning-patterns)
