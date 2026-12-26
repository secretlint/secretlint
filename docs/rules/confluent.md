# @secretlint/secretlint-rule-confluent

A rule for detecting [Confluent Cloud](https://www.confluent.io/) API secrets in your code.

This rule is built into secretlint (`@secretlint/core`), so you do not need to install a package for it.
This rule is in [@secretlint/secretlint-rule-preset-canary](./preset-canary.md), and is not in [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md) yet.

## Usage

Via `.secretlintrc.json`

```json
{
    "rules": [
        {
            "id": "@secretlint/secretlint-rule-confluent"
        }
    ]
}
```

## MessageIDs

### CONFLUENT_API_SECRET

Confluent Cloud API secret is detected. The format is `cflt` followed by 60 characters of Base64. The last 6 characters are a checksum.

**NG** examples (`****` is the rest of the token):

```
cflt****
```

## Options

- `allows: string[]`
    - Allows a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string)

## References

- [Confluent Docs: API keys](https://docs.confluent.io/cloud/current/security/authenticate/workload-identities/service-accounts/api-keys/overview.html)
