# @secretlint/secretlint-rule-kong-konnect

A rule for detecting [Kong Konnect](https://konghq.com/products/kong-konnect) access tokens in your code.

This rule is built into secretlint (`@secretlint/core`), so you do not need to install a package for it.
This rule is in [@secretlint/secretlint-rule-preset-canary](./preset-canary.md), and is not in [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md) yet.

## Usage

Via `.secretlintrc.json`

```json
{
    "rules": [
        {
            "id": "@secretlint/secretlint-rule-kong-konnect"
        }
    ]
}
```

## MessageIDs

### KONG_KONNECT_ACCESS_TOKEN

Kong Konnect access token is detected. The format is `kpat_` (personal) or `spat_` (system account) followed by 49 alphanumeric characters.

**NG** examples (`****` is the rest of the token):

```
kpat_****
spat_****
```

## Options

- `allows: string[]`
    - Allows a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string)

## References

- [Kong/kong-operator: the types of the tokens](https://github.com/Kong/kong-operator/blob/4b57962fdd3014ae3e5afc3e8a1359cb5bd62389/api/konnect/v1alpha1/konnect_apiauthconfiguration_types.go)
