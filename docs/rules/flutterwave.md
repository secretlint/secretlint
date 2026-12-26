# @secretlint/secretlint-rule-flutterwave

A rule for detecting [Flutterwave](https://flutterwave.com/) secret keys in your code.

This rule is built into secretlint (`@secretlint/core`), so you do not need to install a package for it.
This rule is in [@secretlint/secretlint-rule-preset-canary](./preset-canary.md), and is not in [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md) yet.

## Usage

Via `.secretlintrc.json`

```json
{
    "rules": [
        {
            "id": "@secretlint/secretlint-rule-flutterwave"
        }
    ]
}
```

## MessageIDs

### FLUTTERWAVE_SECRET_KEY

Flutterwave secret key is detected. The format is `FLWSECK-` (live) or `FLWSECK_TEST-` (test) followed by 32 alphanumeric characters and `-X`. `-`, 10 or 11 hexadecimal characters, and `vt` can be before `-X`.

**NG** examples (`****` is the rest of the token):

```
FLWSECK-****-X
FLWSECK_TEST-****-X
```

## Options

- `allows: string[]`
    - Allows a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string)

## References

- [Flutterwave/PHP-v3: README](https://github.com/Flutterwave/PHP-v3/blob/1011c34b4015628fd9eefb081fe46b77f5fad2d6/README.md)
- [Flutterwave Docs: Authentication](https://developer.flutterwave.com/v3.0.0/docs/authentication)
