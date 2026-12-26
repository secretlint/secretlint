# @secretlint/secretlint-rule-portainer

A rule for detecting [Portainer](https://www.portainer.io/) access tokens in your code.

This rule is built into secretlint (`@secretlint/core`), so you do not need to install a package for it.
This rule is in [@secretlint/secretlint-rule-preset-canary](./preset-canary.md), and is not in [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md) yet.

## Usage

Via `.secretlintrc.json`

```json
{
    "rules": [
        {
            "id": "@secretlint/secretlint-rule-portainer"
        }
    ]
}
```

## MessageIDs

### PORTAINER_ACCESS_TOKEN

Portainer access token is detected. The format is `ptr_` followed by Base64 of 32 bytes.

**NG** examples (`****` is the rest of the token):

```
ptr_****
```

## Options

- `allows: string[]`
    - Allows a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string)

## References

- [Portainer: generator of the API keys](https://github.com/portainer/portainer/blob/8c2f7164747030c85ad0e183810e32e4cea38861/api/apikey/service.go)
- [Portainer Docs: Accessing the Portainer API](https://docs.portainer.io/api/access)
