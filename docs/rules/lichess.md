# @secretlint/secretlint-rule-lichess

A rule for detecting [Lichess](https://lichess.org/) access tokens in your code.

This rule is built into secretlint (`@secretlint/core`), so you do not need to install a package for it.
This rule is in [@secretlint/secretlint-rule-preset-canary](./preset-canary.md), and is not in [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md) yet.

## Usage

Via `.secretlintrc.json`

```json
{
    "rules": [
        {
            "id": "@secretlint/secretlint-rule-lichess"
        }
    ]
}
```

## MessageIDs

### LICHESS_ACCESS_TOKEN

Lichess access token is detected. The format is `lip_` (personal) or `lio_` (OAuth) followed by 16 to 60 alphanumeric characters.

**NG** examples (`****` is the rest of the token):

```
lip_****
lio_****
```

## Options

- `allows: string[]`
    - Allows a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string)

## References

- [lichess-org/external-engine: README](https://github.com/lichess-org/external-engine/blob/d0eeb24229bae3cf5eb1e6696c0487ea05ef09ad/README.md)
- [GitHub: Supported secret scanning patterns](https://docs.github.com/en/code-security/reference/secret-security/supported-secret-scanning-patterns)
