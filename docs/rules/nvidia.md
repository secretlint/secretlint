# @secretlint/secretlint-rule-nvidia

A rule for detecting [NVIDIA](https://build.nvidia.com/) API keys in your code.

This rule is built into secretlint (`@secretlint/core`), so you do not need to install a package for it.
This rule is in [@secretlint/secretlint-rule-preset-canary](./preset-canary.md), and is not in [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md) yet.

## Usage

Via `.secretlintrc.json`

```json
{
    "rules": [
        {
            "id": "@secretlint/secretlint-rule-nvidia"
        }
    ]
}
```

## MessageIDs

### NVIDIA_API_KEY

NVIDIA API key is detected. The format is `nvapi-` followed by 60 to 70 characters of `[A-Za-z0-9_-]`.

**NG** examples (`****` is the rest of the token):

```
nvapi-****
```

## Options

- `allows: string[]`
    - Allows a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string)

## References

- [NVIDIA NGC Docs: Authorization](https://docs.api.nvidia.com/ngc/docs/2-authorization)
