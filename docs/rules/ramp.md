# @secretlint/secretlint-rule-ramp

A rule for detecting [Ramp](https://ramp.com/) client secrets in your code.

This rule is built into secretlint (`@secretlint/core`), so you do not need to install a package for it.
This rule is in [@secretlint/secretlint-rule-preset-canary](./preset-canary.md), and is not in [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md) yet.

## Usage

Via `.secretlintrc.json`

```json
{
    "rules": [
        {
            "id": "@secretlint/secretlint-rule-ramp"
        }
    ]
}
```

## MessageIDs

### RAMP_CLIENT_SECRET

Ramp client secret is detected. The format is `ramp_sec_` followed by 48 alphanumeric characters.

**NG** examples (`****` is the rest of the token):

```
ramp_sec_****
```

## Options

- `allows: string[]`
    - Allows a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string)

## References

- [ramp-public/ramp-cli: a test](https://github.com/ramp-public/ramp-cli/blob/8dd234a5628550c95164321526528571e1e34a7a/tests/test_agent_create.py)
