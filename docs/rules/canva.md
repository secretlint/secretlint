# @secretlint/secretlint-rule-canva

A rule for detecting [Canva](https://www.canva.com/) client secrets in your code.

This rule is built into secretlint (`@secretlint/core`), so you do not need to install a package for it.
This rule is in [@secretlint/secretlint-rule-preset-canary](./preset-canary.md), and is not in [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md) yet.

## Usage

Via `.secretlintrc.json`

```json
{
    "rules": [
        {
            "id": "@secretlint/secretlint-rule-canva"
        }
    ]
}
```

## MessageIDs

### CANVA_CLIENT_SECRET

Canva client secret is detected. The format is `cnvca` followed by 51 characters of `[A-Za-z0-9_-]`.

**NG** examples (`****` is the rest of the token):

```
cnvca****
```

## Options

- `allows: string[]`
    - Allows a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string)

## References

- [Canva Connect APIs: Generate an access token](https://www.canva.dev/docs/apps/rest-apis/reference/authentication/generate-access-token/)
