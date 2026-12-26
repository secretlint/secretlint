# @secretlint/secretlint-rule-launchdarkly

A rule for detecting [LaunchDarkly](https://launchdarkly.com/) keys in your code.

This rule is built into secretlint (`@secretlint/core`), so you do not need to install a package for it.
This rule is in [@secretlint/secretlint-rule-preset-canary](./preset-canary.md), and is not in [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md) yet.

## Usage

Via `.secretlintrc.json`

```json
{
    "rules": [
        {
            "id": "@secretlint/secretlint-rule-launchdarkly"
        }
    ]
}
```

## MessageIDs

### LAUNCHDARKLY_KEY

LaunchDarkly key is detected. The format is `api-` (access token) or `sdk-` (server-side SDK key) followed by a UUID (version 4).

**NG** examples (`****` is the rest of the token):

```
api-****
sdk-****
```

## Options

- `allows: string[]`
    - Allows a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string)

## References

- [launchdarkly/ld-find-code-refs: the options](https://github.com/launchdarkly/ld-find-code-refs/blob/ce52200bffc00b9be27f257694f6fc274c56da5b/options/options.go)
- [GitHub: Supported secret scanning patterns](https://docs.github.com/en/code-security/reference/secret-security/supported-secret-scanning-patterns)
