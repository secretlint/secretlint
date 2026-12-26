# @secretlint/secretlint-rule-brevo

A rule for detecting [Brevo](https://www.brevo.com/) API keys and SMTP keys in your code.

This rule is built into secretlint (`@secretlint/core`), so you do not need to install a package for it.
This rule is in [@secretlint/secretlint-rule-preset-canary](./preset-canary.md), and is not in [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md) yet.

## Usage

Via `.secretlintrc.json`

```json
{
    "rules": [
        {
            "id": "@secretlint/secretlint-rule-brevo"
        }
    ]
}
```

## MessageIDs

### BREVO_API_KEY

Brevo API key is detected. The format is `xkeysib-` followed by 64 lowercase hexadecimal characters, `-`, and 16 alphanumeric characters.

**NG** examples (`****` is the rest of the token):

```
xkeysib-****
```

### BREVO_SMTP_KEY

Brevo SMTP key is detected. The format is `xsmtpsib-` followed by 64 lowercase hexadecimal characters, `-`, and 16 alphanumeric characters.

**NG** examples (`****` is the rest of the token):

```
xsmtpsib-****
```

## Options

- `allows: string[]`
    - Allows a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string)

## References

- [Brevo API: Create an API key for a sub-account](https://developers.brevo.com/reference/create-an-api-key-for-a-sub-account.md)
- [GitHub: Supported secret scanning patterns](https://docs.github.com/en/code-security/reference/secret-security/supported-secret-scanning-patterns)
