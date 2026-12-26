# @secretlint/secretlint-rule-prefect

A rule for detecting [Prefect](https://www.prefect.io/) API keys in your code.

This rule is built into secretlint (`@secretlint/core`), so you do not need to install a package for it.
This rule is in [@secretlint/secretlint-rule-preset-canary](./preset-canary.md), and is not in [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md) yet.

## Usage

Via `.secretlintrc.json`

```json
{
    "rules": [
        {
            "id": "@secretlint/secretlint-rule-prefect"
        }
    ]
}
```

## MessageIDs

### PREFECT_API_KEY

Prefect API key is detected. The format is `pnu_` (user) or `pnb_` (service account) followed by 36 alphanumeric characters.

**NG** examples (`****` is the rest of the token):

```
pnu_****
pnb_****
```

## Options

- `allows: string[]`
    - Allows a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string)

## References

- [Prefect: check of the prefix in the CLI](https://github.com/PrefectHQ/prefect/blob/07bc6a2475faab33cf21a4a7b02629baba45b300/src/prefect/cli/cloud/__init__.py)
- [Prefect Docs: API keys](https://docs.prefect.io/v3/how-to-guides/cloud/manage-users/api-keys)
