# @secretlint/secretlint-rule-octopus-deploy

A rule for detecting [Octopus Deploy](https://octopus.com/) API keys in your code.

This rule is built into secretlint (`@secretlint/core`), so you do not need to install a package for it.
This rule is in [@secretlint/secretlint-rule-preset-canary](./preset-canary.md), and is not in [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md) yet.

## Usage

Via `.secretlintrc.json`

```json
{
    "rules": [
        {
            "id": "@secretlint/secretlint-rule-octopus-deploy"
        }
    ]
}
```

## MessageIDs

### OCTOPUS_DEPLOY_API_KEY

Octopus Deploy API key is detected. The format is `API-` followed by 26, 30, or 31 characters of `[A-Z0-9]`.

**NG** examples (`****` is the rest of the token):

```
API-****
```

## Options

- `allows: string[]`
    - Allows a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string)

## References

- [Octopus Docs](https://octopus.com/docs/llms-full.txt)
- [Octopus Docs: How to create an API key](https://octopus.com/docs/octopus-rest-api/how-to-create-an-api-key)
