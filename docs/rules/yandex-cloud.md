# @secretlint/secretlint-rule-yandex-cloud

A rule for detecting [Yandex Cloud](https://yandex.cloud/) API keys in your code.

This rule is built into secretlint (`@secretlint/core`), so you do not need to install a package for it.
This rule is in [@secretlint/secretlint-rule-preset-canary](./preset-canary.md), and is not in [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md) yet.

## Usage

Via `.secretlintrc.json`

```json
{
    "rules": [
        {
            "id": "@secretlint/secretlint-rule-yandex-cloud"
        }
    ]
}
```

## MessageIDs

### YANDEX_CLOUD_API_KEY

Yandex Cloud API key is detected. The format is `AQVN` followed by 35 to 38 characters of `[A-Za-z0-9_-]`.

**NG** examples (`****` is the rest of the token):

```
AQVN****
```

## Options

- `allows: string[]`
    - Allows a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string)

## References

- [Yandex Cloud Docs: Searching for Yandex Cloud secrets](https://github.com/yandex-cloud/docs/blob/e4dce5a395a2afebc633becd900cf479823c0b9c/en/security/operations/search-secrets.md)
