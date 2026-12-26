# @secretlint/secretlint-rule-dropbox

A rule for detecting [Dropbox](https://www.dropbox.com/) access tokens in your code.

This rule is built into secretlint (`@secretlint/core`), so you do not need to install a package for it.
This rule is in [@secretlint/secretlint-rule-preset-canary](./preset-canary.md), and is not in [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md) yet.

## Usage

Via `.secretlintrc.json`

```json
{
    "rules": [
        {
            "id": "@secretlint/secretlint-rule-dropbox"
        }
    ]
}
```

## MessageIDs

### DROPBOX_ACCESS_TOKEN

Dropbox access token is detected. The format is `sl.` or `sl.u.` followed by 130 or more characters of `[A-Za-z0-9_-]`.

**NG** examples (`****` is the rest of the token):

```
sl.****
sl.u.****
```

## Options

- `allows: string[]`
    - Allows a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string)

## References

- [dropbox/dbxcli: automation](https://github.com/dropbox/dbxcli/blob/fea1bf5cf271832cb474ac652ebc21847ce6a9c1/docs/automation.md)
