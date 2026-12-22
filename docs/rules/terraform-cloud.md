# @secretlint/secretlint-rule-terraform-cloud

A rule for detecting [HCP Terraform](https://developer.hashicorp.com/terraform/cloud-docs) (Terraform Cloud), Terraform Enterprise, and Vagrant Cloud API tokens in your code.

This rule is built into secretlint (`@secretlint/core`), so you do not need to install a package for it.
This rule is in [@secretlint/secretlint-rule-preset-canary](./preset-canary.md), and is not in [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md) yet.

## Usage

Via `.secretlintrc.json`

```json
{
    "rules": [
        {
            "id": "@secretlint/secretlint-rule-terraform-cloud"
        }
    ]
}
```

## MessageIDs

### TERRAFORM_CLOUD_API_TOKEN

API token of HCP Terraform (Terraform Cloud), Terraform Enterprise, or Vagrant Cloud is detected. The token is 14 characters of `[A-Za-z0-9]`, `.atlasv1.`, and 60 to 70 characters of `[A-Za-z0-9_-]`.

**NG** examples:

```
00000000000000.atlasv1.0000000000000000000000000000000000000000000000000000000000000000000
```

## Options

- `allows: string[]`
    - Allows a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string)

## References

- [HCP Terraform: User tokens API](https://developer.hashicorp.com/terraform/cloud-docs/api-docs/user-tokens)
- [Vagrant Cloud API](https://developer.hashicorp.com/vagrant/vagrant-cloud/api/v1)
