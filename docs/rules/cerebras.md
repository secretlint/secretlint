# @secretlint/secretlint-rule-cerebras

A rule for detecting [Cerebras](https://www.cerebras.ai/) API keys in your code.

This rule is built into secretlint (`@secretlint/core`), so you do not need to install a package for it.
This rule is in [@secretlint/secretlint-rule-preset-canary](./preset-canary.md), and is not in [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md) yet.

## Usage

Via `.secretlintrc.json`

```json
{
    "rules": [
        {
            "id": "@secretlint/secretlint-rule-cerebras"
        }
    ]
}
```

## MessageIDs

### CEREBRAS_API_KEY

Cerebras API key is detected. The format is `csk-` followed by 48 characters of `[a-z0-9]`.

**NG** examples (`****` is the rest of the token):

```
csk-****
```

## Options

- `allows: string[]`
    - Allows a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string)

## References

- [Cerebras/vscode-cerebras-chat: CHANGELOG](https://github.com/Cerebras/vscode-cerebras-chat/blob/e03602fa96f3ddfc8122ea2655bfa39424a5d157/CHANGELOG.md)
