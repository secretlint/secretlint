# @secretlint/secretlint-rule-bitbucket-data-center

A rule for detecting [Bitbucket Data Center](https://www.atlassian.com/software/bitbucket/enterprise) HTTP access tokens in your code.

This rule is built into secretlint (`@secretlint/core`), so you do not need to install a package for it.
This rule is in [@secretlint/secretlint-rule-preset-canary](./preset-canary.md), and is not in [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md) yet.

## Usage

Via `.secretlintrc.json`

```json
{
    "rules": [
        {
            "id": "@secretlint/secretlint-rule-bitbucket-data-center"
        }
    ]
}
```

## MessageIDs

### BITBUCKET_DATA_CENTER_HTTP_ACCESS_TOKEN

Bitbucket Data Center HTTP access token is detected. The format is `BBDC-` followed by 40 to 50 characters of `[A-Za-z0-9+/@_-]`.

**NG** examples (`****` is the rest of the token):

```
BBDC-****
```

## Options

- `allows: string[]`
    - Allows a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string)

## References

- [GitHub: Supported secret scanning patterns](https://docs.github.com/en/code-security/reference/secret-security/supported-secret-scanning-patterns)
