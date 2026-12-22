# @secretlint/secretlint-rule-mongodb-atlas

A rule for detecting [MongoDB Atlas](https://www.mongodb.com/atlas) service account secrets in your code.

This rule is built into secretlint (`@secretlint/core`), so you do not need to install a package for it.
This rule is in [@secretlint/secretlint-rule-preset-canary](./preset-canary.md), and is not in [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md) yet.

## Usage

Via `.secretlintrc.json`

```json
{
    "rules": [
        {
            "id": "@secretlint/secretlint-rule-mongodb-atlas"
        }
    ]
}
```

## MessageIDs

### MONGODB_ATLAS_SERVICE_ACCOUNT_SECRET

MongoDB Atlas service account secret is detected. The secret is `mdb_sa_sk_` followed by 40 characters of `[A-Za-z0-9_-]`.
The client ID (`mdb_sa_id_`) is not a secret, so this rule does not report it.

**NG** examples:

```
mdb_sa_sk_0000000000000000000000000000000000000000
```

## Options

- `allows: string[]`
    - Allows a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string)

## References

- [MongoDB Docs: Service accounts overview](https://www.mongodb.com/docs/atlas/api/service-accounts-overview/)
- [GitHub Docs: Supported secret scanning patterns](https://docs.github.com/en/code-security/secret-scanning/introduction/supported-secret-scanning-patterns)
