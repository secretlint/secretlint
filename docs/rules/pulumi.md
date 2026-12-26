# @secretlint/secretlint-rule-pulumi

A rule for detecting [Pulumi](https://www.pulumi.com/) access tokens in your code.

This rule is built into secretlint (`@secretlint/core`), so you do not need to install a package for it.
This rule is in [@secretlint/secretlint-rule-preset-canary](./preset-canary.md), and is not in [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md) yet.

## Usage

Via `.secretlintrc.json`

```json
{
    "rules": [
        {
            "id": "@secretlint/secretlint-rule-pulumi"
        }
    ]
}
```

## MessageIDs

### PULUMI_ACCESS_TOKEN

Pulumi access token is detected. The format is `pul-` followed by 40 lowercase hexadecimal characters.

**NG** examples (`****` is the rest of the token):

```
pul-****
```

## Options

- `allows: string[]`
    - Allows a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string)

## References

- [Pulumi Blog: GitHub token scanning service](https://www.pulumi.com/blog/github-token-scanning-service/)
- [Pulumi Docs: Access tokens](https://www.pulumi.com/docs/pulumi-cloud/access-management/access-tokens/)
