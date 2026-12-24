# @secretlint/secretlint-rule-polar

A rule for detecting [Polar](https://polar.sh/) access tokens and webhook secrets in your code.

This rule is built into secretlint (`@secretlint/core`), so you do not need to install a package for it.
This rule is in [@secretlint/secretlint-rule-preset-canary](./preset-canary.md), and is not in [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md) yet.

## Usage

Via `.secretlintrc.json`

```json
{
    "rules": [
        {
            "id": "@secretlint/secretlint-rule-polar"
        }
    ]
}
```

## MessageIDs

### POLAR_ACCESS_TOKEN

Polar access token is detected. The token is `polar_oat_` (organization) or `polar_pat_` (personal) followed by 43 characters of `[A-Za-z0-9]`.

**NG** examples (`****` is the rest of the token):

```
polar_oat_****
```

### POLAR_WEBHOOK_SECRET

Polar webhook secret is detected. The secret is `polar_whs_` followed by 43 characters of `[A-Za-z0-9]`.
Anyone who has it can send a forged webhook event that your application accepts.

Polar issues new webhook secrets with the prefix `whsec_` since June 2026. This rule does not detect them, because other services use the same prefix.

**NG** examples (`****` is the rest of the secret):

```
polar_whs_****
```

## Options

- `allows: string[]`
    - Allows a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string)

## References

- [Polar Docs: Organization access tokens](https://docs.polar.sh/integrate/oat)
- [Polar: prefix of the webhook secrets before the change to `whsec_`](https://github.com/polarsource/polar/blob/35fdc341cb5e09c636bd9c0fb333086f5a7ed557/server/polar/oauth2/constants.py)
- [Polar: generator of the tokens](https://github.com/polarsource/polar/blob/main/server/polar/kit/crypto.py)
