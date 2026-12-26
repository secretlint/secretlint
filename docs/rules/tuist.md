# @secretlint/secretlint-rule-tuist

A rule for detecting [Tuist](https://tuist.dev/) account tokens in your code.

This rule is built into secretlint (`@secretlint/core`), so you do not need to install a package for it.
This rule is in [@secretlint/secretlint-rule-preset-canary](./preset-canary.md), and is not in [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md) yet.

## Usage

Via `.secretlintrc.json`

```json
{
    "rules": [
        {
            "id": "@secretlint/secretlint-rule-tuist"
        }
    ]
}
```

## MessageIDs

### TUIST_ACCOUNT_TOKEN

Tuist account token is detected. The format is `tuist_` followed by a UUID, `_`, and Base64 of 20 bytes.

**NG** examples (`****` is the rest of the token):

```
tuist_****
```

## Options

- `allows: string[]`
    - Allows a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string)

## References

- [Tuist: generator of the account tokens](https://github.com/tuist/tuist/blob/06fb65510469eeb5e4b724e4051e0347c3d1d60d/server/lib/tuist/accounts.ex)
