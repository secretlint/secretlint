# @secretlint/secretlint-rule-azure-key

A rule for detecting [Azure](https://azure.microsoft.com/) service keys and Azure DevOps personal access tokens that have the signature of Microsoft in your code.

This rule is built into secretlint (`@secretlint/core`), so you do not need to install a package for it.
This rule is in [@secretlint/secretlint-rule-preset-canary](./preset-canary.md), and is not in [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md) yet.

## Usage

Via `.secretlintrc.json`

```json
{
    "rules": [
        {
            "id": "@secretlint/secretlint-rule-azure-key"
        }
    ]
}
```

## MessageIDs

### AZURE_KEY

A key of an Azure service, or an Azure DevOps personal access token, is detected.
The key is 84 characters of `[A-Za-z0-9]`, and has the signature `JQQJ99`, `JQQJ9D`, or `JQQJ9H` after 52 characters.
Older keys without the signature are not detected.

**NG** examples (`****` is the rest of the token):

```
****JQQJ99****
```

### AZURE_ENTRA_CLIENT_SECRET

Client secret of a Microsoft Entra ID (Azure AD) application is detected. The secret has `7Q~` or `8Q~` after the first 3 characters.

### AZURE_STORAGE_ACCOUNT_KEY

Account key of Azure Storage is detected. The key is 88 characters of Base64 that has the signature `+ASt`. The older keys do not have the signature, so the rule does not detect them.

## Options

- `allows: string[]`
    - Allows a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string)

## References

- [Microsoft Security Utilities: high confidence patterns](https://github.com/microsoft/security-utilities/blob/main/GeneratedRegexPatterns/HighConfidenceSecurityModels.json)
- [Azure DevOps: Use personal access tokens](https://learn.microsoft.com/en-us/azure/devops/organizations/accounts/use-personal-access-tokens-to-authenticate)
- [microsoft/security-utilities: patterns of the keys](https://github.com/microsoft/security-utilities/blob/0a3df267d62030a6eb89acc913a9a0a4c8b709bc/GeneratedRegexPatterns/PreciselyClassifiedSecurityKeys.json)
