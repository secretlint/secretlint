# @secretlint/secretlint-rule-val-town

A rule for detecting [Val Town](https://www.val.town/) API tokens in your code.

This rule is built into secretlint (`@secretlint/core`), so you do not need to install a package for it.
This rule is in [@secretlint/secretlint-rule-preset-canary](./preset-canary.md), and is not in [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md) yet.

## Usage

Via `.secretlintrc.json`

```json
{
    "rules": [
        {
            "id": "@secretlint/secretlint-rule-val-town"
        }
    ]
}
```

## MessageIDs

### VAL_TOWN_API_TOKEN

Val Town API token is detected. The format is `vtwn_` followed by 20 to 80 characters of `[A-Za-z0-9_-]`, with a digit or more.

**NG** examples (`****` is the rest of the token):

```
vtwn_****
```

## Options

- `allows: string[]`
    - Allows a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string)

## References

- [val-town/vt: the configuration of the CLI](https://github.com/val-town/vt/blob/ee2b4f1100a3bf4aa739120a0eaeca94ae386d22/src/cmd/lib/config.ts)
