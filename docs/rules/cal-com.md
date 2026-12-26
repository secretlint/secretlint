# @secretlint/secretlint-rule-cal-com

A rule for detecting [Cal.com](https://cal.com/) API keys in your code.

This rule is built into secretlint (`@secretlint/core`), so you do not need to install a package for it.
This rule is in [@secretlint/secretlint-rule-preset-canary](./preset-canary.md), and is not in [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md) yet.

## Usage

Via `.secretlintrc.json`

```json
{
    "rules": [
        {
            "id": "@secretlint/secretlint-rule-cal-com"
        }
    ]
}
```

## MessageIDs

### CAL_COM_API_KEY

Cal.com API key is detected. The format is `cal_live_` followed by 32 lowercase hexadecimal characters.

**NG** examples (`****` is the rest of the token):

```
cal_live_****
```

## Options

- `allows: string[]`
    - Allows a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string)

## References

- [Cal.com Docs](https://cal.com/docs/llms-full.txt)
- [Cal.com Docs: API reference](https://cal.com/docs/api-reference/v2/introduction)
