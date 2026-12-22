# @secretlint/secretlint-rule-flyio

A rule for detecting [Fly.io](https://fly.io/) access tokens in your code.

This rule is built into secretlint (`@secretlint/core`), so you do not need to install a package for it.
This rule is in [@secretlint/secretlint-rule-preset-canary](./preset-canary.md), and is not in [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md) yet.

## Usage

Via `.secretlintrc.json`

```json
{
    "rules": [
        {
            "id": "@secretlint/secretlint-rule-flyio"
        }
    ]
}
```

## MessageIDs

### FLYIO_ACCESS_TOKEN

Fly.io access token is detected. The token is `fm2_` followed by base64 characters, with an optional `FlyV1 ` before it.

**NG** examples:

```
FlyV1 fm2_000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000
```

## Options

- `allows: string[]`
    - Allows a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string)

## References

- [Fly.io Docs: Access tokens](https://fly.io/docs/security/tokens/)
- [Fly.io: macaroon](https://github.com/superfly/macaroon/blob/main/macaroon.go)
