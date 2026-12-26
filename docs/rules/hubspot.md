# @secretlint/secretlint-rule-hubspot

A rule for detecting [HubSpot](https://www.hubspot.com/) access tokens in your code.

This rule is built into secretlint (`@secretlint/core`), so you do not need to install a package for it.
This rule is in [@secretlint/secretlint-rule-preset-canary](./preset-canary.md), and is not in [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md) yet.

## Usage

Via `.secretlintrc.json`

```json
{
    "rules": [
        {
            "id": "@secretlint/secretlint-rule-hubspot"
        }
    ]
}
```

## MessageIDs

### HUBSPOT_ACCESS_TOKEN

HubSpot access token is detected. The format is `pat-` followed by the region such as `na1`, `-`, and a UUID.

**NG** examples (`****` is the rest of the token):

```
pat-na1-****
pat-eu1-****
pat-ap1-****
```

## Options

- `allows: string[]`
    - Allows a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string)

## References

- [HubSpot Docs: Legacy private apps](https://developers.hubspot.com/docs/apps/legacy-apps/private-apps/overview)
- [GitHub: Supported secret scanning patterns](https://docs.github.com/en/code-security/reference/secret-security/supported-secret-scanning-patterns)
