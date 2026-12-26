# @secretlint/secretlint-rule-deno-deploy

A rule for detecting [Deno Deploy](https://deno.com/deploy) access tokens in your code.

This rule is built into secretlint (`@secretlint/core`), so you do not need to install a package for it.
This rule is in [@secretlint/secretlint-rule-preset-canary](./preset-canary.md), and is not in [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md) yet.

## Usage

Via `.secretlintrc.json`

```json
{
    "rules": [
        {
            "id": "@secretlint/secretlint-rule-deno-deploy"
        }
    ]
}
```

## MessageIDs

### DENO_DEPLOY_ACCESS_TOKEN

Deno Deploy access token is detected. The format is `ddp_` (personal), `ddo_` (organization), or `ddw_` (temporary) followed by 36 alphanumeric characters.

**NG** examples (`****` is the rest of the token):

```
ddp_****
ddo_****
ddw_****
```

## Options

- `allows: string[]`
    - Allows a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string)

## References

- [denoland/deploy-cli: AGENTS.md](https://github.com/denoland/deploy-cli/blob/fa62060cdebf5d38e37175dc4c9d37516d665212/AGENTS.md)
- [GitHub: Supported secret scanning patterns](https://docs.github.com/en/code-security/reference/secret-security/supported-secret-scanning-patterns)
