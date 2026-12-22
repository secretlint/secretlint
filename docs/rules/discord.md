# @secretlint/secretlint-rule-discord

A rule for detecting [Discord](https://discord.com/) webhook URLs in your code.

This rule is built into secretlint (`@secretlint/core`), so you do not need to install a package for it.
This rule is in [@secretlint/secretlint-rule-preset-canary](./preset-canary.md), and is not in [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md) yet.

## Usage

Via `.secretlintrc.json`

```json
{
    "rules": [
        {
            "id": "@secretlint/secretlint-rule-discord"
        }
    ]
}
```

## MessageIDs

### DISCORD_WEBHOOK_URL

URL of a Discord webhook is detected. Anyone who has the URL can post messages to the channel.

**NG** examples:

```
https://discord.com/api/webhooks/000000000000000000/00000000000000000000000000000000000000000000000000000000000000000000
```

## Options

- `allows: string[]`
    - Allows a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string)

## References

- [Discord Developer Docs: Webhook resource](https://docs.discord.com/developers/resources/webhook)
