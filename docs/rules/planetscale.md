# @secretlint/secretlint-rule-planetscale

A rule for detecting [PlanetScale](https://planetscale.com/) service tokens, OAuth tokens, and database passwords in your code.

This rule is built into secretlint (`@secretlint/core`), so you do not need to install a package for it.
This rule is in [@secretlint/secretlint-rule-preset-canary](./preset-canary.md), and is not in [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md) yet.

## Usage

Via `.secretlintrc.json`

```json
{
    "rules": [
        {
            "id": "@secretlint/secretlint-rule-planetscale"
        }
    ]
}
```

## MessageIDs

### PLANETSCALE_TOKEN

PlanetScale service token, OAuth token, or database password is detected. It is `pscale_tkn_`, `pscale_oauth_`, or `pscale_pw_` followed by 32 to 64 characters of `[A-Za-z0-9_.-]`. The last character is not a period, because it is the end of a sentence in most cases.

**NG** examples:

```
pscale_tkn_0000000000000000000000000000000000000000000
```

## Options

- `allows: string[]`
    - Allows a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string)

## References

- [PlanetScale CLI: configuration](https://github.com/planetscale/cli/blob/main/internal/config/config.go)
- [GitHub Docs: Supported secret scanning patterns](https://docs.github.com/en/code-security/secret-scanning/introduction/supported-secret-scanning-patterns)
