# @secretlint/secretlint-rule-linear

[Linear](https://linear.app) rule for secretlint.

This rule is built into secretlint (`@secretlint/core`), so you do not need to install a package for it.
This rule is in [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md).

## MessageIDs

### LINEAR_API_TOKEN
> found linear api token: ${props.ID}

Linear API tokens should be private.

### LINEAR_OAUTH_ACCESS_TOKEN
> found Linear OAuth access token: ${props.TOKEN}

Linear OAuth access tokens start with `lin_oauth_`.

- [Linear Changelog: GitHub secret scanning](https://linear.app/changelog/2021-08-19-github-secret-scanning)

## Options

- `allows: string[]`
    - Allows a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string)
