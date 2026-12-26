# @secretlint/secretlint-rule-wandb

A rule for detecting [Weights & Biases](https://wandb.ai/) API keys in your code.

This rule is built into secretlint (`@secretlint/core`), so you do not need to install a package for it.
This rule is in [@secretlint/secretlint-rule-preset-canary](./preset-canary.md), and is not in [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md) yet.

## Usage

Via `.secretlintrc.json`

```json
{
    "rules": [
        {
            "id": "@secretlint/secretlint-rule-wandb"
        }
    ]
}
```

## MessageIDs

### WANDB_API_KEY

Weights & Biases API key is detected. The format is `wandb_v1_` followed by 77 or 78 characters of `[A-Za-z0-9_]`.

**NG** examples (`****` is the rest of the token):

```
wandb_v1_****
```

## Options

- `allows: string[]`
    - Allows a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string)

## References

- [W&B Docs: Why does my API key fail with "must be 40 characters"?](https://docs.wandb.ai/support/models/articles/why-does-my-api-key-fail-with-must-be-40-characters.md)
- [W&B Docs: API keys](https://docs.wandb.ai/platform/hosting/iam/api-keys.md)
