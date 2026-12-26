# @secretlint/secretlint-rule-persona

A rule for detecting [Persona](https://withpersona.com/) API keys in your code.

This rule is built into secretlint (`@secretlint/core`), so you do not need to install a package for it.
This rule is in [@secretlint/secretlint-rule-preset-canary](./preset-canary.md), and is not in [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md) yet.

## Usage

Via `.secretlintrc.json`

```json
{
    "rules": [
        {
            "id": "@secretlint/secretlint-rule-persona"
        }
    ]
}
```

## MessageIDs

### PERSONA_API_KEY

Persona API key is detected. The format is `persona_production_` or `persona_sandbox_` followed by 20 to 80 characters of `[A-Za-z0-9_-]`, with a digit or more.

**NG** examples (`****` is the rest of the token):

```
persona_production_****
persona_sandbox_****
```

## Options

- `allows: string[]`
    - Allows a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string)

## References

- [Persona Docs: API keys](https://docs.withpersona.com/api-keys)
