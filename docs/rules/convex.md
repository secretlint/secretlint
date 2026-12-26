# @secretlint/secretlint-rule-convex

A rule for detecting [Convex](https://www.convex.dev/) deploy keys in your code.

This rule is built into secretlint (`@secretlint/core`), so you do not need to install a package for it.
This rule is in [@secretlint/secretlint-rule-preset-canary](./preset-canary.md), and is not in [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md) yet.

## Usage

Via `.secretlintrc.json`

```json
{
    "rules": [
        {
            "id": "@secretlint/secretlint-rule-convex"
        }
    ]
}
```

## MessageIDs

### CONVEX_DEPLOY_KEY

Convex deploy key is detected. The format is the type such as `prod`, the name of the deployment or the project, `|`, and Base64 that starts with `eyJ`.

**NG** examples (`****` is the rest of the token):

```
prod:qualified-jaguar-123|eyJ****
dev:joyful-jaguar-123|eyJ****
project:team-slug:project-slug|eyJ****
preview:team-slug:project-slug|eyJ****
```

## Options

- `allows: string[]`
    - Allows a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string)

## References

- [Convex Docs: Deploy key types](https://docs.convex.dev/cli/deploy-key-types)
