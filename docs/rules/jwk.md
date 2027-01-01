# @secretlint/secretlint-rule-jwk

A rule for detecting private keys in the format of [JSON Web Key (JWK)](https://www.rfc-editor.org/rfc/rfc7517.html) in your code.

This rule is built into secretlint (`@secretlint/core`), so you do not need to install a package for it.
This rule is in [@secretlint/secretlint-rule-preset-canary](./preset-canary.md), and is not in [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md) yet.

## Usage

Via `.secretlintrc.json`

```json
{
    "rules": [
        {
            "id": "@secretlint/secretlint-rule-jwk"
        }
    ]
}
```

## MessageIDs

### JWK_PRIVATE_KEY

A JWK that has a private key is detected. The whole object is reported, because an RSA key has other private members than `d`.

| `kty`       | Private member | Length of the value (base64url)                              |
| ----------- | -------------- | ------------------------------------------------------------ |
| `EC`, `OKP` | `d`            | 43, 64, 75, 76, or 88 characters, the sizes of the curves    |
| `RSA`       | `d`            | 160 to 2800 characters, for a modulus of 1024 bits or larger |
| `AKP`       | `priv`         | 43 characters, a seed of ML-DSA                              |

The members can be in any order. A key in a JWK Set (`{ "keys": [...] }`), with the padding `=`, in a JSON string with escaped quotes, and in an object of JavaScript or Python is detected too.

A JWK or a JWK Set that is encoded to base64 or base64url in one line (`eyJrdHki...`) is decoded, and it is reported only if it has a private key. A public key such as `did:jwk:eyJrdHki...` is not reported.

This rule does not report:

- A JWK that has only a public key, which has no private member
- A symmetric key (`"kty": "oct"`)
- A JWK that has a nested object, or a value with `{` or `}`

**NG** examples (`****` is the rest of the value):

```json
{ "kty": "EC", "crv": "P-256", "x": "****", "y": "****", "d": "****" }
```

## Options

- `allows: string[]`
    - Allows a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string)
    - It is compared with the whole object, also when the JWK is encoded to base64, so a key for tests can be allowed by its `kid`:

```json
{
    "rules": [
        {
            "id": "@secretlint/secretlint-rule-jwk",
            "options": {
                "allows": ["/\"kid\": *\"test-key\"/"]
            }
        }
    ]
}
```

## References

- [RFC 7517: JSON Web Key (JWK)](https://www.rfc-editor.org/rfc/rfc7517.html)
- [RFC 7518: JSON Web Algorithms (JWA), Cryptographic Algorithms for Keys](https://www.rfc-editor.org/rfc/rfc7518.html#section-6)
- [RFC 8037: CFRG Elliptic Curve Diffie-Hellman (ECDH) and Signatures in JOSE](https://www.rfc-editor.org/rfc/rfc8037.html#section-2)
- [RFC 9964: ML-DSA for JSON Object Signing and Encryption (JOSE) and CBOR Object Signing and Encryption (COSE)](https://www.rfc-editor.org/rfc/rfc9964.html)
