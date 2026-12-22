# @secretlint/secretlint-rule-heroku

A rule for detecting [Heroku](https://www.heroku.com/) API keys and OAuth access tokens in your code.

This rule is built into secretlint (`@secretlint/core`), so you do not need to install a package for it.
This rule is in [@secretlint/secretlint-rule-preset-canary](./preset-canary.md), and is not in [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md) yet.

## Usage

Via `.secretlintrc.json`

```json
{
    "rules": [
        {
            "id": "@secretlint/secretlint-rule-heroku"
        }
    ]
}
```

## MessageIDs

### HEROKU_API_KEY

Heroku API key or OAuth access token is detected. The key is `HRKU-` followed by a UUID, or `HRKU-AA` followed by 58 characters of `[A-Za-z0-9_-]`.
An older key that is only a UUID is not detected.

**NG** examples:

```
HRKU-AA0000000000000000000000000000000000000000000000000000000000
```

## Options

- `allows: string[]`
    - Allows a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string)

## References

- [Heroku Changelog: Heroku OAuth access tokens are now prefixed](https://devcenter.heroku.com/changelog-items/2842)
- [GitHub Docs: Supported secret scanning patterns](https://docs.github.com/en/code-security/secret-scanning/introduction/supported-secret-scanning-patterns)
