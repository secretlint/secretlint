# @secretlint/secretlint-rule-datastax-astra

A rule for detecting [DataStax Astra DB](https://www.datastax.com/products/datastax-astra) application tokens in your code.

This rule is built into secretlint (`@secretlint/core`), so you do not need to install a package for it.
This rule is in [@secretlint/secretlint-rule-preset-canary](./preset-canary.md), and is not in [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md) yet.

## Usage

Via `.secretlintrc.json`

```json
{
    "rules": [
        {
            "id": "@secretlint/secretlint-rule-datastax-astra"
        }
    ]
}
```

## MessageIDs

### DATASTAX_ASTRA_DB_APPLICATION_TOKEN

DataStax Astra DB application token is detected. The format is `AstraCS:` followed by 20 to 128 characters of `[A-Za-z0-9:]`.

**NG** examples (`****` is the rest of the token):

```
AstraCS:****
```

## Options

- `allows: string[]`
    - Allows a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string)

## References

- [DataStax Docs: Manage application tokens](https://docs.datastax.com/en/astra-db-serverless/administration/manage-application-tokens.html)
