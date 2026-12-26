# @secretlint/secretlint-rule-aikido

A rule for detecting [Aikido](https://www.aikido.dev/) CI tokens and client secrets in your code.

This rule is built into secretlint (`@secretlint/core`), so you do not need to install a package for it.
This rule is in [@secretlint/secretlint-rule-preset-canary](./preset-canary.md), and is not in [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md) yet.

## Usage

Via `.secretlintrc.json`

```json
{
    "rules": [
        {
            "id": "@secretlint/secretlint-rule-aikido"
        }
    ]
}
```

## MessageIDs

### AIKIDO_CI_TOKEN

Aikido CI token is detected. The format is `AIK_CI_`, `AIK_CI_US_`, or `AIK_CI_ME_` followed by 64 alphanumeric characters.

**NG** examples (`****` is the rest of the token):

```
AIK_CI_****
AIK_CI_US_****
AIK_CI_ME_****
```

### AIKIDO_CLIENT_SECRET

Aikido client secret is detected. The format is `AIK_SECRET_` followed by 64 alphanumeric characters.

**NG** examples (`****` is the rest of the token):

```
AIK_SECRET_****
```

## Options

- `allows: string[]`
    - Allows a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string)

## References

- [AikidoSec/ci-api-client: check of the API key](https://github.com/AikidoSec/ci-api-client/blob/54dfca0b35764492cdecb93cca5174021a6d5bce/src/commands/apiKey.ts)
