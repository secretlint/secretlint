# @secretlint/secretlint-rule-asaas

A rule for detecting [Asaas](https://www.asaas.com/) API keys in your code.

This rule is built into secretlint (`@secretlint/core`), so you do not need to install a package for it.
This rule is in [@secretlint/secretlint-rule-preset-canary](./preset-canary.md), and is not in [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md) yet.

## Usage

Via `.secretlintrc.json`

```json
{
    "rules": [
        {
            "id": "@secretlint/secretlint-rule-asaas"
        }
    ]
}
```

## MessageIDs

### ASAAS_API_KEY

Asaas API key is detected. The format is `$aact_prod_` (production) or `$aact_hmlg_` (sandbox) followed by 20 or more characters of `[A-Za-z0-9+/=:-]`.

**NG** examples (`****` is the rest of the token):

```
$aact_prod_****
$aact_hmlg_****
```

## Options

- `allows: string[]`
    - Allows a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string)

## References

- [Asaas changelog: prefix of the API keys](https://docs.asaas.com/changelog/novidade-novo-prefixo-de-identifica%C3%A7%C3%A3o-das-chaves-api)
