# @secretlint/secretlint-rule-telnyx

A rule for detecting [Telnyx](https://telnyx.com/) API keys in your code.

This rule is built into secretlint (`@secretlint/core`), so you do not need to install a package for it.
This rule is in [@secretlint/secretlint-rule-preset-canary](./preset-canary.md), and is not in [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md) yet.

## Usage

Via `.secretlintrc.json`

```json
{
    "rules": [
        {
            "id": "@secretlint/secretlint-rule-telnyx"
        }
    ]
}
```

## MessageIDs

### TELNYX_API_KEY

Telnyx API key is detected. The format is `KEY` and 32 uppercase hexadecimal characters, `_`, and 22 alphanumeric characters. `KEY` and the hexadecimal characters without the rest are the ID of the key, and are not reported.

**NG** examples (`****` is the rest of the token):

```
KEY****_****
```

## Options

- `allows: string[]`
    - Allows a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string)

## References

- [team-telnyx/telnyx-code-examples: an example](https://github.com/team-telnyx/telnyx-code-examples/blob/ec1a15eea44f4017a12565f3e9cfe6ff4f33b358/shipment-agent/README.md)
