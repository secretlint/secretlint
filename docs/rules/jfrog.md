# @secretlint/secretlint-rule-jfrog

A rule for detecting [JFrog](https://jfrog.com/) API keys and reference tokens in your code.

This rule is built into secretlint (`@secretlint/core`), so you do not need to install a package for it.
This rule is in [@secretlint/secretlint-rule-preset-canary](./preset-canary.md), and is not in [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md) yet.

## Usage

Via `.secretlintrc.json`

```json
{
    "rules": [
        {
            "id": "@secretlint/secretlint-rule-jfrog"
        }
    ]
}
```

## MessageIDs

### JFROG_API_KEY

JFrog API key is detected. The format is `AKCp` followed by 69 alphanumeric characters.

**NG** examples (`****` is the rest of the token):

```
AKCp****
```

### JFROG_REFERENCE_TOKEN

JFrog reference token is detected. The format is `cmVmd` followed by 59 alphanumeric characters. It is Base64 of `reftkn:`.

**NG** examples (`****` is the rest of the token):

```
cmVmd****
```

## Options

- `allows: string[]`
    - Allows a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string)

## References

- [JFrog Docs: Identity tokens](https://docs.jfrog.com/user-management/docs/identity-tokens)
