# @secretlint/secretlint-rule-e2b

A rule for detecting [E2B](https://e2b.dev/) API keys in your code.

This rule is built into secretlint (`@secretlint/core`), so you do not need to install a package for it.
This rule is in [@secretlint/secretlint-rule-preset-canary](./preset-canary.md), and is not in [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md) yet.

## Usage

Via `.secretlintrc.json`

```json
{
    "rules": [
        {
            "id": "@secretlint/secretlint-rule-e2b"
        }
    ]
}
```

## MessageIDs

### E2B_API_KEY

E2B API key is detected. The format is `e2b_` followed by 40 lowercase hexadecimal characters.

**NG** examples (`****` is the rest of the token):

```
e2b_****
```

## Options

- `allows: string[]`
    - Allows a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string)

## References

- [e2b-dev/E2B: the Python client](https://github.com/e2b-dev/E2B/blob/3b5bddd7d9c47439c782a8e32d32eaf6b977c5d4/packages/desktop-python/e2b_desktop/client.py)
