# @secretlint/secretlint-rule-contentful

A rule for detecting [Contentful](https://www.contentful.com/) personal access tokens in your code.

This rule is built into secretlint (`@secretlint/core`), so you do not need to install a package for it.
This rule is in [@secretlint/secretlint-rule-preset-canary](./preset-canary.md), and is not in [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md) yet.

## Usage

Via `.secretlintrc.json`

```json
{
    "rules": [
        {
            "id": "@secretlint/secretlint-rule-contentful"
        }
    ]
}
```

## MessageIDs

### CONTENTFUL_PERSONAL_ACCESS_TOKEN

Contentful personal access token is detected. The format is `CFPAT-` followed by 43 to 46 characters of `[A-Za-z0-9_-]`, or 64 lowercase hexadecimal characters.

**NG** examples (`****` is the rest of the token):

```
CFPAT-****
```

## Options

- `allows: string[]`
    - Allows a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string)

## References

- [Contentful Docs: Content Management API](https://www.contentful.com/developers/docs/references/content-management-api/)
- [GitHub: Supported secret scanning patterns](https://docs.github.com/en/code-security/reference/secret-security/supported-secret-scanning-patterns)
