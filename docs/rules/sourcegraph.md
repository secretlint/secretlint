# @secretlint/secretlint-rule-sourcegraph

A rule for detecting [Sourcegraph](https://sourcegraph.com/) access tokens in your code.

This rule is built into secretlint (`@secretlint/core`), so you do not need to install a package for it.
This rule is in [@secretlint/secretlint-rule-preset-canary](./preset-canary.md), and is not in [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md) yet.

## Usage

Via `.secretlintrc.json`

```json
{
    "rules": [
        {
            "id": "@secretlint/secretlint-rule-sourcegraph"
        }
    ]
}
```

## MessageIDs

### SOURCEGRAPH_ACCESS_TOKEN

Sourcegraph access token is detected. The token is `sgp_`, an optional instance identifier, and 40 hexadecimal characters.

**NG** examples:

```
sgp_0000000000000000000000000000000000000000
```

## Options

- `allows: string[]`
    - Allows a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string)

## References

- [Sourcegraph CLI: access token](https://github.com/sourcegraph/src-cli/blob/main/cmd/src/auth_token.go)
- [GitHub Docs: Supported secret scanning patterns](https://docs.github.com/en/code-security/secret-scanning/introduction/supported-secret-scanning-patterns)
