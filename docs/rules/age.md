# @secretlint/secretlint-rule-age

A rule for detecting [age](https://github.com/FiloSottile/age) secret keys in your code.

This rule is built into secretlint (`@secretlint/core`), so you do not need to install a package for it.
This rule is in [@secretlint/secretlint-rule-preset-canary](./preset-canary.md), and is not in [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md) yet.

## Usage

Via `.secretlintrc.json`

```json
{
    "rules": [
        {
            "id": "@secretlint/secretlint-rule-age"
        }
    ]
}
```

## MessageIDs

### AGE_SECRET_KEY

Secret key of [age](https://github.com/FiloSottile/age) is detected. The key is `AGE-SECRET-KEY-1` or `AGE-SECRET-KEY-PQ-1` followed by 58 characters.
A recipient (`age1...`) is a public key, so this rule does not report it.

**NG** examples:

```
AGE-SECRET-KEY-1QQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQQ
```

## Options

- `allows: string[]`
    - Allows a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string)

## References

- [C2SP: The age file encryption format](https://github.com/C2SP/C2SP/blob/main/age.md)
