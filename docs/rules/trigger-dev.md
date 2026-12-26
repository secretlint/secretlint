# @secretlint/secretlint-rule-trigger-dev

A rule for detecting [Trigger.dev](https://trigger.dev/) secret keys and access tokens in your code.

This rule is built into secretlint (`@secretlint/core`), so you do not need to install a package for it.
This rule is in [@secretlint/secretlint-rule-preset-canary](./preset-canary.md), and is not in [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md) yet.

## Usage

Via `.secretlintrc.json`

```json
{
    "rules": [
        {
            "id": "@secretlint/secretlint-rule-trigger-dev"
        }
    ]
}
```

## MessageIDs

### TRIGGER_DEV_SECRET_KEY

Trigger.dev secret key is detected. The format is `tr_dev_`, `tr_stg_`, `tr_prod_`, or `tr_preview_` followed by 20, 24, or 30 alphanumeric characters. `sk_` can follow the prefix.

**NG** examples (`****` is the rest of the token):

```
tr_dev_****
tr_stg_****
tr_prod_****
tr_preview_****
```

### TRIGGER_DEV_ACCESS_TOKEN

Trigger.dev access token is detected. The format is `tr_pat_` (personal) or `tr_oat_` (organization) followed by 40 or 42 alphanumeric characters.

**NG** examples (`****` is the rest of the token):

```
tr_pat_****
tr_oat_****
```

## Options

- `allows: string[]`
    - Allows a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string)

## References

- [Trigger.dev Docs: Leaked keys](https://trigger.dev/docs/apikeys/leaked-keys)
- [Trigger.dev: format of the keys](https://github.com/triggerdotdev/trigger.dev/blob/33ff850594f22d5bb0303c45cc9a5be500c6e039/packages/core/src/v3/apiKeys.ts)
