# @secretlint/secretlint-rule-dynatrace

A rule for detecting [Dynatrace](https://www.dynatrace.com/) access tokens and OAuth client secrets in your code.

This rule is built into secretlint (`@secretlint/core`), so you do not need to install a package for it.
This rule is in [@secretlint/secretlint-rule-preset-canary](./preset-canary.md), and is not in [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md) yet.

## Usage

Via `.secretlintrc.json`

```json
{
    "rules": [
        {
            "id": "@secretlint/secretlint-rule-dynatrace"
        }
    ]
}
```

## MessageIDs

### DYNATRACE_TOKEN

Dynatrace access token or OAuth client secret is detected. It is a prefix such as `dt0c01`, `.`, 24 characters, `.`, and 64 characters of `[A-Z0-9]`.
The part before the last `.` is the token identifier, which is not a secret, so this rule does not report it alone.

**NG** examples:

```
dt0c01.000000000000000000000000.0000000000000000000000000000000000000000000000000000000000000000
```

## Options

- `allows: string[]`
    - Allows a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string)

## References

- [Dynatrace Docs: Access tokens](https://docs.dynatrace.com/docs/manage/identity-access-management/access-tokens-and-oauth-clients/access-tokens)
