# @secretlint/secretlint-rule-anthropic

A rule for detecting Anthropic Claude API keys in your code.

This rule is built into secretlint (`@secretlint/core`), so you do not need to install a package for it.
This rule is in [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md).

## Usage

Via `.secretlintrc.json`(Recommended)

```json
{
    "rules": [
        {
            "id": "@secretlint/secretlint-rule-anthropic"
        }
    ]
}
```

## MessageIDs

### ANTHROPIC_API_KEY

Anthropic Claude API key is detected.

**NG** examples:

```
sk-ant-api03-R2D2C3P0BEEP_BOOP_BUZZ_WHIRR_CLICK_SPIN_TURN_JUMP_SKIP_HOP_DANCE_SING_PLAY_WORK_LEARN_GROW_LOVE_LIVEigAA
```

### ANTHROPIC_ADMIN_API_KEY

Anthropic Admin API key is detected. The key is `sk-ant-admin01-` and 95 characters that end with `AA`.

- [Admin API | Claude Docs](https://platform.claude.com/docs/en/manage-claude/admin-api)

### ANTHROPIC_OAUTH_TOKEN

Anthropic OAuth token is detected. An access token starts with `sk-ant-oat01-`, and a refresh token starts with `sk-ant-ort01-`. Both have 95 characters that end with `AA` after the prefix.

- [Workload identity federation reference | Claude Docs](https://platform.claude.com/docs/en/manage-claude/wif-reference)

### ANTHROPIC_OAUTH_CLIENT_SECRET

Anthropic OAuth client secret is detected. The secret is `sk-ant-ocs01-` and 95 characters that end with `AA`.

- [Set up and publish your sign-in app | Claude Docs](https://platform.claude.com/docs/en/manage-claude/oauth-apps/sign-in-with-claude-setup)

## Options

- `allows: string[]`
    - Allows a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string)
