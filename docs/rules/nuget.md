# @secretlint/secretlint-rule-nuget

A rule for detecting [NuGet](https://www.nuget.org/) API keys in your code.

This rule is built into secretlint (`@secretlint/core`), so you do not need to install a package for it.
This rule is in [@secretlint/secretlint-rule-preset-canary](./preset-canary.md), and is not in [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md) yet.

## Usage

Via `.secretlintrc.json`

```json
{
    "rules": [
        {
            "id": "@secretlint/secretlint-rule-nuget"
        }
    ]
}
```

## MessageIDs

### NUGET_API_KEY

NuGet API key is detected. The format is `oy2` followed by 43 characters of lowercase Base32.

**NG** examples (`****` is the rest of the token):

```
oy2****
```

## Options

- `allows: string[]`
    - Allows a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string)

## References

- [NuGet Gallery: format of the API keys](https://github.com/NuGet/NuGetGallery/blob/e7340a6efd1b81e20fbd6d1406575009b6685d80/src/NuGetGallery.Services/Authentication/ApiKeyV4.cs)
