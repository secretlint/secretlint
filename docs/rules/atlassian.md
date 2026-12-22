# @secretlint/secretlint-rule-atlassian

A rule for detecting [Atlassian](https://www.atlassian.com/) API tokens and Bitbucket access tokens in your code.

This rule is built into secretlint (`@secretlint/core`), so you do not need to install a package for it.
This rule is in [@secretlint/secretlint-rule-preset-canary](./preset-canary.md), and is not in [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md) yet.

## Usage

Via `.secretlintrc.json`

```json
{
    "rules": [
        {
            "id": "@secretlint/secretlint-rule-atlassian"
        }
    ]
}
```

## MessageIDs

### ATLASSIAN_API_TOKEN

Atlassian API token of Jira, Confluence, Bitbucket, and so on is detected. The token is `ATATT3`, characters of `[A-Za-z0-9_-]`, `=`, and 8 uppercase hexadecimal characters.

**NG** examples:

```
ATATT3xFfGF0000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000=00000000
```

### BITBUCKET_ACCESS_TOKEN

Access token of a repository, a project, or a workspace of Bitbucket Cloud is detected. The token starts with `ATCTT3`, and has the same shape as an Atlassian API token.

**NG** examples:

```
ATCTT3xFfGN0000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000=00000000
```

## Options

- `allows: string[]`
    - Allows a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string)

## References

- [Atlassian Support: Manage API tokens for your Atlassian account](https://support.atlassian.com/atlassian-account/docs/manage-api-tokens-for-your-atlassian-account/)
- [Bitbucket Support: Access tokens](https://support.atlassian.com/bitbucket-cloud/docs/access-tokens/)
- [GitHub Docs: Supported secret scanning patterns](https://docs.github.com/en/code-security/secret-scanning/introduction/supported-secret-scanning-patterns)
