# @secretlint/secretlint-rule-wakatime

A rule for detecting [WakaTime](https://wakatime.com/) API keys in your code.

This rule is built into secretlint (`@secretlint/core`), so you do not need to install a package for it.
This rule is in [@secretlint/secretlint-rule-preset-canary](./preset-canary.md), and is not in [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md) yet.

## Usage

Via `.secretlintrc.json`

```json
{
    "rules": [
        {
            "id": "@secretlint/secretlint-rule-wakatime"
        }
    ]
}
```

## MessageIDs

### WAKATIME_API_KEY

WakaTime API key is detected. The format is `waka_` followed by a UUID.

**NG** examples (`****` is the rest of the token):

```
waka_****
```

## Options

- `allows: string[]`
    - Allows a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string)

## References

- [wakatime/browser-wakatime: check of the API key](https://github.com/wakatime/browser-wakatime/blob/c8ff484f00c87bbf79f06b91ffac201328cb1da4/src/utils/apiKey.ts)
