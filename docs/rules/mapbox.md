# @secretlint/secretlint-rule-mapbox

A rule for detecting [Mapbox](https://www.mapbox.com/) secret access tokens in your code.

This rule is built into secretlint (`@secretlint/core`), so you do not need to install a package for it.
This rule is in [@secretlint/secretlint-rule-preset-canary](./preset-canary.md), and is not in [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md) yet.

## Usage

Via `.secretlintrc.json`

```json
{
    "rules": [
        {
            "id": "@secretlint/secretlint-rule-mapbox"
        }
    ]
}
```

## MessageIDs

### MAPBOX_SECRET_ACCESS_TOKEN

Mapbox secret access token is detected. The token is `sk.`, a payload that starts with `eyJ1Ijoi`, `.`, and 22 characters.
A public token (`pk.`) is for web pages, so this rule does not report it.

**NG** examples:

```
sk.eyJ1Ijoi00000000000000000000000000000000000000000000000000.0000000000000000000000
```

## Options

- `allows: string[]`
    - Allows a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string)

## References

- [Mapbox Docs: Access token](https://docs.mapbox.com/help/glossary/access-token/)
- [GitHub Docs: Supported secret scanning patterns](https://docs.github.com/en/code-security/secret-scanning/introduction/supported-secret-scanning-patterns)
