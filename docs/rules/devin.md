# @secretlint/secretlint-rule-devin

A rule for detecting [Devin](https://devin.ai/) API keys in your code.

This rule is built into secretlint (`@secretlint/core`), so you do not need to install a package for it.
This rule is in [@secretlint/secretlint-rule-preset-canary](./preset-canary.md), and is not in [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md) yet.

## Usage

Via `.secretlintrc.json`

```json
{
    "rules": [
        {
            "id": "@secretlint/secretlint-rule-devin"
        }
    ]
}
```

## MessageIDs

### DEVIN_API_KEY

Devin API key is detected. The format is `cog_` followed by 52 characters of `[a-z2-7]`.

**NG** examples (`****` is the rest of the token):

```
cog_****
```

## Options

- `allows: string[]`
    - Allows a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string)

## References

- [CognitionAI/devin-outpost-k8s: README](https://github.com/CognitionAI/devin-outpost-k8s/blob/c5909d878d829d4333cd36f3477189126a6fbd8b/README.md)
