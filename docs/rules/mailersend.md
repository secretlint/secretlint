# @secretlint/secretlint-rule-mailersend

A rule for detecting [MailerSend](https://www.mailersend.com/) API tokens in your code.

This rule is built into secretlint (`@secretlint/core`), so you do not need to install a package for it.
This rule is in [@secretlint/secretlint-rule-preset-canary](./preset-canary.md), and is not in [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md) yet.

## Usage

Via `.secretlintrc.json`

```json
{
    "rules": [
        {
            "id": "@secretlint/secretlint-rule-mailersend"
        }
    ]
}
```

## MessageIDs

### MAILERSEND_API_TOKEN

MailerSend API token is detected. The format is `mlsn.` followed by 30 to 100 alphanumeric characters.

**NG** examples (`****` is the rest of the token):

```
mlsn.****
```

## Options

- `allows: string[]`
    - Allows a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string)

## References

- [MailerSend API](https://developers.mailersend.com/llms-full.txt)
