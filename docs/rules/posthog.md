# @secretlint/secretlint-rule-posthog

A rule for detecting [PostHog](https://posthog.com/) personal API keys in your code.

This rule is built into secretlint (`@secretlint/core`), so you do not need to install a package for it.
This rule is in [@secretlint/secretlint-rule-preset-canary](./preset-canary.md), and is not in [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md) yet.

## Usage

Via `.secretlintrc.json`

```json
{
    "rules": [
        {
            "id": "@secretlint/secretlint-rule-posthog"
        }
    ]
}
```

## MessageIDs

### POSTHOG_PERSONAL_API_KEY

PostHog personal API key is detected. The key is `phx_` followed by 43 to 48 characters of `[A-Za-z0-9]`.
A project API key (`phc_`) is public, so this rule does not report it.

**NG** examples:

```
phx_00000000000000000000000000000000000000000000000
```

## Options

- `allows: string[]`
    - Allows a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string)

## References

- [PostHog Docs: API overview](https://posthog.com/docs/api)
- [PostHog: generator of the tokens](https://github.com/PostHog/posthog/blob/master/posthog/models/utils.py)
