# @secretlint/secretlint-rule-buildkite

A rule for detecting [Buildkite](https://buildkite.com/) API access tokens in your code.

This rule is built into secretlint (`@secretlint/core`), so you do not need to install a package for it.
This rule is in [@secretlint/secretlint-rule-preset-canary](./preset-canary.md), and is not in [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md) yet.

## Usage

Via `.secretlintrc.json`

```json
{
    "rules": [
        {
            "id": "@secretlint/secretlint-rule-buildkite"
        }
    ]
}
```

## MessageIDs

### BUILDKITE_API_ACCESS_TOKEN

Buildkite API access token is detected. The token is `bkua_` followed by 38 to 128 characters of `[A-Za-z0-9_.-]`.

**NG** examples (`****` is the rest of the token):

```
bkua_****
```

### BUILDKITE_TOKEN

Another Buildkite token, such as an agent token or a cluster token, is detected. The token is one of the prefixes below followed by 38 to 2,048 characters of `[A-Za-z0-9_.-]`.

`bkaa_`, `bkjat_`, `bkaj_`, `bkar_`, `bkawi_`, `bkur_`, `bktx_`, `bkcqt_`, `bkct_`, `bkpt_`, `bkrt_`, `bktr_`, `bkat_`, `bkpat_`, `bkps_`, `bkwi_`

## Options

- `allows: string[]`
    - Allows a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string)

## References

- [Buildkite Docs: Tokens](https://buildkite.com/docs/platform/security/tokens)
- [buildkite/agent: token prefixes and characters](https://github.com/buildkite/agent/blob/11987879900ddc8e83d86862b951d3219b0f0275/internal/redact/redact.go)
- [GitHub Docs: Supported secret scanning patterns](https://docs.github.com/en/code-security/secret-scanning/introduction/supported-secret-scanning-patterns)
