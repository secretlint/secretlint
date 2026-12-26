# @secretlint/secretlint-rule-browserbase

A rule for detecting [Browserbase](https://www.browserbase.com/) API keys in your code.

This rule is built into secretlint (`@secretlint/core`), so you do not need to install a package for it.
This rule is in [@secretlint/secretlint-rule-preset-canary](./preset-canary.md), and is not in [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md) yet.

## Usage

Via `.secretlintrc.json`

```json
{
    "rules": [
        {
            "id": "@secretlint/secretlint-rule-browserbase"
        }
    ]
}
```

## MessageIDs

### BROWSERBASE_API_KEY

Browserbase API key is detected. The format is `bb_live_` followed by 20 to 64 characters of `[A-Za-z0-9_-]`, with a digit or more.

**NG** examples (`****` is the rest of the token):

```
bb_live_****
```

## Options

- `allows: string[]`
    - Allows a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string)

## References

- [Browserbase Docs: Quickstart](https://docs.browserbase.com/integrations/vercel/agent-browser/quickstart)
