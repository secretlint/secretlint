# @secretlint/secretlint-rule-langfuse

A rule for detecting [Langfuse](https://langfuse.com/) secret keys in your code.

This rule is built into secretlint (`@secretlint/core`), so you do not need to install a package for it.
This rule is in [@secretlint/secretlint-rule-preset-canary](./preset-canary.md), and is not in [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md) yet.

## Usage

Via `.secretlintrc.json`

```json
{
    "rules": [
        {
            "id": "@secretlint/secretlint-rule-langfuse"
        }
    ]
}
```

## MessageIDs

### LANGFUSE_SECRET_KEY

Langfuse secret key is detected. The key is `sk-lf-` followed by a UUID.
A public key (`pk-lf-`) is not a secret, so this rule does not report it.

**NG** examples (`****` is the rest of the token):

```
sk-lf-****
```

## Options

- `allows: string[]`
    - Allows a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string)

## References

- [Langfuse Docs: Public API](https://langfuse.com/docs/api-and-data-platform/features/public-api)
