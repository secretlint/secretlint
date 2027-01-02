# @secretlint/secretlint-rule-privatekey

A secretlint rule for PrivateKey.

This rule is built into secretlint (`@secretlint/core`), so you do not need to install a package for it.
This rule is in [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md).

## Usage

Via `.secretlintrc.json`(Recommended)

```json
{
    "rules": [
        {
            "id": "@secretlint/privatekey"
        }
    ]
}
```

## MessageIDs

### PrivateKey
> found private key: {{KEY}}

Private Key should be private.

- https://en.wikipedia.org/wiki/Public-key_cryptography

#### What is reported

Private keys in the PEM format, and OpenPGP private keys:

| Header | Keys |
| --- | --- |
| `-----BEGIN PRIVATE KEY-----` | PKCS#8: RSA, EC, Ed25519, Ed448, X25519, X448, ML-DSA, and others |
| `-----BEGIN EC PRIVATE KEY-----` | EC keys of every curve, such as P-256, P-384, and secp256k1 |
| `-----BEGIN RSA PRIVATE KEY-----`, `-----BEGIN DSA PRIVATE KEY-----` | RSA and DSA |
| `-----BEGIN OPENSSH PRIVATE KEY-----` | Keys of `ssh-keygen`, also with a passphrase |
| `-----BEGIN PGP PRIVATE KEY BLOCK-----` | OpenPGP keys, such as `gpg --armor --export-secret-keys`, also with a passphrase |

A key in a string is reported too, when its line breaks are written as `\n`, `\r\n`, or `\\n` (escaped twice), or when its `/` is written as `\/`.

#### What is not reported

- An encrypted key with the header `-----BEGIN ENCRYPTED PRIVATE KEY-----`, or with `Proc-Type: 4,ENCRYPTED`
- A placeholder, such as `...`, `xxx`, or a text that is not the start of a key
- A short key (less than 130 bytes, such as Ed25519) whose length differs from the length written in the key, because a part of it is cut or replaced
- An OpenPGP key that is shorter than the length written in it

## Options

- `allows: string[]`
    - Allows a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string)

## References

- [RFC 5915: Elliptic Curve Private Key Structure](https://datatracker.ietf.org/doc/html/rfc5915)
- [RFC 5958: Asymmetric Key Packages](https://datatracker.ietf.org/doc/html/rfc5958)
- [RFC 7468: Textual Encodings of PKIX, PKCS, and CMS Structures](https://datatracker.ietf.org/doc/html/rfc7468)
- [RFC 8410: Algorithm Identifiers for Ed25519, Ed448, X25519, and X448](https://datatracker.ietf.org/doc/html/rfc8410)
- [RFC 9881: Algorithm Identifiers for ML-DSA](https://datatracker.ietf.org/doc/html/rfc9881)
- [RFC 9580: OpenPGP](https://datatracker.ietf.org/doc/html/rfc9580)
