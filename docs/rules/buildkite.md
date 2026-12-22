# @secretlint/secretlint-rule-buildkite

A rule for detecting [Buildkite](https://buildkite.com/) API access tokens in your code.

This rule is built into secretlint (`@secretlint/core`), so you do not need to install a package for it.
This rule is in [@secretlint/secretlint-rule-preset-canary](./preset-canary.md), and is not in [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md) yet.

## Usage

Via `.secretlintrc.json`

```json
{
    "rules": [
        {
            "id": "@secretlint/secretlint-rule-buildkite"
        }
    ]
}
```

## MessageIDs

### BUILDKITE_API_ACCESS_TOKEN

Buildkite API access token is detected. The token is `bkua_` followed by 40 characters of `[a-z0-9]`.

**NG** examples:

```
bkua_0000000000000000000000000000000000000000
```

## Options

- `allows: string[]`
    - Allows a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string)

## References

- [Buildkite Docs: Tokens](https://buildkite.com/docs/platform/security/tokens)
- [GitHub Docs: Supported secret scanning patterns](https://docs.github.com/en/code-security/secret-scanning/introduction/supported-secret-scanning-patterns)
