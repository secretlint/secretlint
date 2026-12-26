# @secretlint/secretlint-rule-square

A rule for detecting [Square](https://squareup.com/) application secrets in your code.

This rule is built into secretlint (`@secretlint/core`), so you do not need to install a package for it.
This rule is in [@secretlint/secretlint-rule-preset-canary](./preset-canary.md), and is not in [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md) yet.

## Usage

Via `.secretlintrc.json`

```json
{
    "rules": [
        {
            "id": "@secretlint/secretlint-rule-square"
        }
    ]
}
```

## MessageIDs

### SQUARE_APPLICATION_SECRET

Square application secret is detected. The format is `sq0csp-` (production) or `sandbox-sq0csb-` (sandbox) followed by 43 characters of `[A-Za-z0-9_-]`.

**NG** examples (`****` is the rest of the token):

```
sq0csp-****
sandbox-sq0csb-****
```

## Options

- `allows: string[]`
    - Allows a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string)

## References

- [Square API Reference: Obtain token](https://developer.squareup.com/reference/square/o-auth/obtain-token)
- [Square Docs: Receive, store, and manage OAuth tokens](https://developer.squareup.com/docs/oauth-api/receive-and-manage-tokens)
- [GitHub: Supported secret scanning patterns](https://docs.github.com/en/code-security/reference/secret-security/supported-secret-scanning-patterns)
