# @secretlint/secretlint-rule-helicone

A rule for detecting [Helicone](https://www.helicone.ai/) API keys in your code.

This rule is built into secretlint (`@secretlint/core`), so you do not need to install a package for it.
This rule is in [@secretlint/secretlint-rule-preset-canary](./preset-canary.md), and is not in [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md) yet.

## Usage

Via `.secretlintrc.json`

```json
{
    "rules": [
        {
            "id": "@secretlint/secretlint-rule-helicone"
        }
    ]
}
```

## MessageIDs

### HELICONE_API_KEY

Helicone API key is detected. The format is `sk-helicone-` followed by 4 groups of 7 characters of `[a-z0-9]`. `proxy-`, `eu-`, and `rl-` can follow the prefix.

**NG** examples (`****` is the rest of the token):

```
sk-helicone-****
```

## Options

- `allows: string[]`
    - Allows a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string)

## References

- [Helicone Docs](https://docs.helicone.ai/llms-full.txt)
