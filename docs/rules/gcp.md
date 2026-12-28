# @secretlint/secretlint-rule-gcp

A secretlint rule for GCP.

This rule is built into secretlint (`@secretlint/core`), so you do not need to install a package for it.
This rule is in [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md).

## Usage

Via `.secretlintrc.json`(Recommended)

```json
{
    "rules": [
        {
            "id": "@secretlint/secretlint-rule-gcp"
        }
    ]
}
```

## MessageIDs

### PrivateKeyP12
> found GCP Service Account's private key(p12): {{FILE_NAME}}

This p12 file includes private key for GCP Service Account.

GCP Service Account's private key(PKCS12 format) is not encrypted data.
Because, the pass phase for this p12 file is `notasecret`.

- https://cloud.google.com/iam/docs/reference/rest/v1/projects.serviceAccounts.keys#serviceaccountprivatekeytype

### PrivateKeyJSON
> found GCP Service Account's private key(json): {{FILE_NAME}}

This JSON file includes private key for GCP Service Account.

## Options

- `allowPrivateKeyIds: string[]`
    - Allows the JSON keys that have one of these `private_key_id`
- `allowFileNames: string[]`
    - Allows the `.p12` keys that have one of these file names. The directories are not a part of the file name
    - It has no effect on a JSON key
- `allows: string[]` (deprecated)
    - Use `allowPrivateKeyIds` or `allowFileNames` instead. See [Migrate from `allows`](#migrate-from-allows)

An item of `allowPrivateKeyIds` and `allowFileNames` is one of these:

- A string, which is compared with the whole value. `key.p12` does not allow `my-key.p12`
- A regular expression in the form `/…/`, such as `"/^test-.*\\.p12$/"`. Flags can follow it, such as `"/…/i"`

```json
{
    "rules": [
        {
            "id": "@secretlint/secretlint-rule-gcp",
            "options": {
                "allowPrivateKeyIds": ["0123456789abcdef0123456789abcdef01234567"],
                "allowFileNames": ["/^test-.*\\.p12$/"]
            }
        }
    ]
}
```

When you use [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md), write the entry of the rule in `rules` of the preset.

### Why a JSON key is allowed by its ID

`private_key_id` is different for each key, and it is not a secret: Google Cloud shows it as the key ID in [the list of the keys](https://docs.cloud.google.com/iam/docs/keys-list-get).
A file name and `client_email` stay the same when the key is replaced with a new one, so allowing one of them would hide the new key.

A `.p12` key is allowed by its file name, because the rule does not read an ID from the file. A new key under an allowed file name is not reported.

### Migrate from `allows`

`allows` still works. It is a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string), and a string also matches a part of the value.

| What `allows` matches | Use instead |
| --- | --- |
| `private_key_id` of a JSON key | `allowPrivateKeyIds` |
| `private_key` of a JSON key | `allowPrivateKeyIds` with the `private_key_id` of the key |
| File name of a `.p12` key | `allowFileNames` |
