# @secretlint/secretlint-rule-infracost

A rule for detecting [Infracost](https://www.infracost.io/) API keys in your code.

This rule is built into secretlint (`@secretlint/core`), so you do not need to install a package for it.
This rule is in [@secretlint/secretlint-rule-preset-canary](./preset-canary.md), and is not in [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md) yet.

## Usage

Via `.secretlintrc.json`

```json
{
    "rules": [
        {
            "id": "@secretlint/secretlint-rule-infracost"
        }
    ]
}
```

## MessageIDs

### INFRACOST_API_KEY

Infracost API key is detected. The format is `ico-` followed by 32 alphanumeric characters.

**NG** examples (`****` is the rest of the token):

```
ico-****
```

## Options

- `allows: string[]`
    - Allows a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string)

## References

- [infracost/ci: README](https://github.com/infracost/ci/blob/3c03f5c52738f5dadd27666b6244bf6a5fb1eb80/README.md)
