# @secretlint/secretlint-rule-onesignal

A rule for detecting [OneSignal](https://onesignal.com/) API keys in your code.

This rule is built into secretlint (`@secretlint/core`), so you do not need to install a package for it.
This rule is in [@secretlint/secretlint-rule-preset-canary](./preset-canary.md), and is not in [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md) yet.

## Usage

Via `.secretlintrc.json`

```json
{
    "rules": [
        {
            "id": "@secretlint/secretlint-rule-onesignal"
        }
    ]
}
```

## MessageIDs

### ONESIGNAL_API_KEY

OneSignal API key is detected. The format is `os_v2_app_` (app) or `os_v2_org_` (organization) followed by 103 characters of lowercase Base32.

**NG** examples (`****` is the rest of the token):

```
os_v2_app_****
os_v2_org_****
```

## Options

- `allows: string[]`
    - Allows a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string)

## References

- [OneSignal Docs](https://documentation.onesignal.com/llms-full.txt)
