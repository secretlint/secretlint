# @secretlint/secretlint-rule-settlemint

A rule for detecting [SettleMint](https://www.settlemint.com/) access tokens in your code.

This rule is built into secretlint (`@secretlint/core`), so you do not need to install a package for it.
This rule is in [@secretlint/secretlint-rule-preset-canary](./preset-canary.md), and is not in [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md) yet.

## Usage

Via `.secretlintrc.json`

```json
{
    "rules": [
        {
            "id": "@secretlint/secretlint-rule-settlemint"
        }
    ]
}
```

## MessageIDs

### SETTLEMINT_ACCESS_TOKEN

SettleMint access token is detected. The format is `sm_pat_` (personal), `sm_sat_` (service), or `sm_aat_` (application) followed by 16 alphanumeric characters.

**NG** examples (`****` is the rest of the token):

```
sm_pat_****
sm_sat_****
sm_aat_****
```

## Options

- `allows: string[]`
    - Allows a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string)

## References

- [settlemint/sdk: the prompt of the token](https://github.com/settlemint/sdk/blob/6232a2479f20d5801d4fcb40733a70aaced6c50a/sdk/cli/src/prompts/pat.prompt.ts)
