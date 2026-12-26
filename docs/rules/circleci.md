# @secretlint/secretlint-rule-circleci

A rule for detecting [CircleCI](https://circleci.com/) personal API tokens and project API tokens in your code.

This rule is built into secretlint (`@secretlint/core`), so you do not need to install a package for it.
This rule is in [@secretlint/secretlint-rule-preset-canary](./preset-canary.md), and is not in [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md) yet.

## Usage

Via `.secretlintrc.json`

```json
{
    "rules": [
        {
            "id": "@secretlint/secretlint-rule-circleci"
        }
    ]
}
```

## MessageIDs

### CIRCLECI_PERSONAL_API_TOKEN

CircleCI personal API token is detected. The format is `CCIPAT_` followed by a Base58 ID, `_`, and 40 lowercase hexadecimal characters.

**NG** examples (`****` is the rest of the token):

```
CCIPAT_****
```

### CIRCLECI_PROJECT_API_TOKEN

CircleCI project API token is detected. The format is `CCIPRJ_` followed by a Base58 ID, `_`, and 40 lowercase hexadecimal characters. A token in the URL of a status badge is not reported, because the badge of a private project needs it in public.

**NG** examples (`****` is the rest of the token):

```
CCIPRJ_****
```

## Options

- `allows: string[]`
    - Allows a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string)

## References

- [CircleCI Changelog: New format for API Access Tokens](https://circleci.com/changelog/new-format-for-api-access-tokens/)
- [CircleCI Docs: Managing API tokens](https://circleci.com/docs/guides/toolkit/managing-api-tokens/)
- [CircleCI Docs: Status badges](https://circleci.com/docs/guides/integration/status-badges/)
