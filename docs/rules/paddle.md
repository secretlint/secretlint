# @secretlint/secretlint-rule-paddle

A rule for detecting [Paddle](https://www.paddle.com/) API keys in your code.

This rule is built into secretlint (`@secretlint/core`), so you do not need to install a package for it.
This rule is in [@secretlint/secretlint-rule-preset-canary](./preset-canary.md), and is not in [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md) yet.

## Usage

Via `.secretlintrc.json`

```json
{
    "rules": [
        {
            "id": "@secretlint/secretlint-rule-paddle"
        }
    ]
}
```

## MessageIDs

### PADDLE_API_KEY

Paddle API key is detected. The key is `pdl_live_apikey_` or `pdl_sdbx_apikey_`, 26 characters, `_`, 22 characters, `_`, and 3 characters.

**NG** examples:

```
pdl_live_apikey_00000000000000000000000000_0000000000000000000000_000
```

## Options

- `allows: string[]`
    - Allows a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string)

## References

- [Paddle: API keys](https://developer.paddle.com/api-reference/about/api-keys)
