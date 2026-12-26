# @secretlint/secretlint-rule-render

A rule for detecting [Render](https://render.com/) API keys in your code.

This rule is built into secretlint (`@secretlint/core`), so you do not need to install a package for it.
This rule is in [@secretlint/secretlint-rule-preset-canary](./preset-canary.md), and is not in [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md) yet.

## Usage

Via `.secretlintrc.json`

```json
{
    "rules": [
        {
            "id": "@secretlint/secretlint-rule-render"
        }
    ]
}
```

## MessageIDs

### RENDER_API_KEY

Render API key is detected. The format is `rnd_` followed by 28 alphanumeric characters.

**NG** examples (`****` is the rest of the token):

```
rnd_****
```

## Options

- `allows: string[]`
    - Allows a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string)

## References

- [Render Docs](https://render.com/docs/llms-full.txt)
- [Render Docs: The Render API](https://render.com/docs/api)
