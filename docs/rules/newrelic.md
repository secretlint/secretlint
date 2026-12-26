# @secretlint/secretlint-rule-newrelic

A rule for detecting [New Relic](https://newrelic.com/) user keys in your code.

This rule is built into secretlint (`@secretlint/core`), so you do not need to install a package for it.
This rule is in [@secretlint/secretlint-rule-preset-canary](./preset-canary.md), and is not in [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md) yet.

## Usage

Via `.secretlintrc.json`

```json
{
    "rules": [
        {
            "id": "@secretlint/secretlint-rule-newrelic"
        }
    ]
}
```

## MessageIDs

### NEW_RELIC_USER_KEY

New Relic user key is detected. The format is `NRAK-` followed by 27 characters of `[A-Z0-9]`.

**NG** examples (`****` is the rest of the token):

```
NRAK-****
```

## Options

- `allows: string[]`
    - Allows a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string)

## References

- [New Relic Docs: New Relic API keys](https://docs.newrelic.com/docs/apis/intro-apis/new-relic-api-keys/)
- [newrelic/rusty-hog: the pattern of the user keys](https://github.com/newrelic/rusty-hog/blob/9da595ad204f017cff576ffac5bce7f2bed1be2f/README.md)
