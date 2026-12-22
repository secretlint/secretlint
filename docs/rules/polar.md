# @secretlint/secretlint-rule-polar

A rule for detecting [Polar](https://polar.sh/) access tokens in your code.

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

**NG** examples:

```
polar_oat_0000000000000000000000000000000000000000000
```

## Options

- `allows: string[]`
    - Allows a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string)

## References

- [Polar Docs: Organization access tokens](https://docs.polar.sh/integrate/oat)
- [Polar: generator of the tokens](https://github.com/polarsource/polar/blob/main/server/polar/kit/crypto.py)
