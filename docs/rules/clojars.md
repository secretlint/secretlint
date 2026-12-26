# @secretlint/secretlint-rule-clojars

A rule for detecting [Clojars](https://clojars.org/) deploy tokens in your code.

This rule is built into secretlint (`@secretlint/core`), so you do not need to install a package for it.
This rule is in [@secretlint/secretlint-rule-preset-canary](./preset-canary.md), and is not in [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md) yet.

## Usage

Via `.secretlintrc.json`

```json
{
    "rules": [
        {
            "id": "@secretlint/secretlint-rule-clojars"
        }
    ]
}
```

## MessageIDs

### CLOJARS_DEPLOY_TOKEN

Clojars deploy token is detected. The format is `CLOJARS_` followed by 60 lowercase hexadecimal characters.

**NG** examples (`****` is the rest of the token):

```
CLOJARS_****
```

## Options

- `allows: string[]`
    - Allows a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string)

## References

- [Clojars: generator of the deploy tokens](https://github.com/clojars/clojars-web/blob/2252252a5f90f6d1bdbb112c9b29733131e9e09a/src/clojars/models/deploy_token.clj)
- [Clojars Wiki: Deploy tokens](https://github.com/clojars/clojars-web/wiki/Deploy-Tokens)
