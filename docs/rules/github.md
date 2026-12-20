# @secretlint/secretlint-rule-github

A secretlint rule for GitHub.

This rule is built into secretlint (`@secretlint/core`), so you do not need to install a package for it.
This rule is in [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md).

## Usage

Via `.secretlintrc.json`(Recommended)

```json
{
    "rules": [
        {
            "id": "@secretlint/secretlint-rule-github"
        }
    ]
}
```

## MessageIDs

### GITHUB_TOKEN

> found GitHub Token({{typeName}}): {{KEY}}

Disallow to write GitHub Token.

- `ghp_` for Personal Access Tokens
- `gho_` for OAuth Access tokens
- `ghu_` for GitHub App user-to-server tokens
- `ghs_` for GitHub App server-to-server tokens
- `ghr_` for GitHub App refresh tokens
- `github_pat_` for fine-grained personal access tokens

This rule can detect a new format of GitHub Token.

- [Authentication token format updates are generally available | GitHub Changelog](https://github.blog/changelog/2021-03-31-authentication-token-format-updates-are-generally-available/)
- [Introducing fine-grained personal access tokens for GitHub | The GitHub Blog](https://github.blog/2022-10-18-introducing-fine-grained-personal-access-tokens-for-github/)

## Options

- `allows: string[]`
    - Allows a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string)
- `checkChecksum: boolean` (default: `true`)
    - Validate the CRC32 checksum of classic 40-character tokens (`ghp_`, `gho_`, `ghu_`, `ghs_`, and `ghr_` with a Base62 body), and do not report a match whose checksum is invalid, such as a made-up example token. Set `false` to report these matches too.
    - A classic token has 30 Base62 characters of random data and a six-character Base62 CRC32 checksum of that data. See [Behind GitHub's new authentication token formats](https://github.blog/engineering/platform-security/behind-githubs-new-authentication-token-formats/).
    - Fine-grained personal access tokens (`github_pat_`), JWT-style installation tokens, and other token shapes are reported as before. Their checksum is not checked.
    - The check runs locally. A valid checksum does not mean that the token is active.

```json
{
    "rules": [
        {
            "id": "@secretlint/secretlint-rule-github",
            "options": {
                "checkChecksum": false
            }
        }
    ]
}
```
