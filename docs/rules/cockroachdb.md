# @secretlint/secretlint-rule-cockroachdb

A rule for detecting [CockroachDB Cloud](https://www.cockroachlabs.com/) API keys in your code.

This rule is built into secretlint (`@secretlint/core`), so you do not need to install a package for it.
This rule is in [@secretlint/secretlint-rule-preset-canary](./preset-canary.md), and is not in [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md) yet.

## Usage

Via `.secretlintrc.json`

```json
{
    "rules": [
        {
            "id": "@secretlint/secretlint-rule-cockroachdb"
        }
    ]
}
```

## MessageIDs

### COCKROACHDB_CLOUD_API_KEY

CockroachDB Cloud API key is detected. The format is `CCDB1_` followed by an ID of 22 characters, `_`, and 40 alphanumeric characters.

**NG** examples (`****` is the rest of the token):

```
CCDB1_****
```

## Options

- `allows: string[]`
    - Allows a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string)

## References

- [cockroachdb/terraform-provider-cockroach: the API key resource](https://github.com/cockroachdb/terraform-provider-cockroach/blob/56ba4118b73bc1d771ecc2be8de9eaa34ecc6fc0/internal/provider/api_key_resource.go)
- [CockroachDB Docs: Manage service accounts and API keys](https://www.cockroachlabs.com/docs/cockroachcloud/managing-access)
