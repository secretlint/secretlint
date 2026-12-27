# @secretlint/secretlint-rule-pattern

A secretlint rule that checks for RegEx patterns

This rule is built into secretlint (`@secretlint/core`), so you do not need to install a package for it.
This rule is not in [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md). It runs only when the configuration file lists its rule id.

## Usage

Via `.secretlintrc.json`(Recommended)

```json
{
  "rules": [
    {
      "id": "@secretlint/secretlint-rule-pattern",
      "options": {
        "patterns": [
          {
            "name": "credentials",
            "patterns": [
              "/password\\s*=\\s*(?<password>[\\w\\d!@#$%^&(){}\\[\\]:\";'<>,.?\/~`_+-=|]{1,256})\\b.*/",
              "/apikey\\s*=\\s*(?<apikey>[\\w\\d]{8,})\\b.*/",
              "/token\\s*=\\s*(?<token>[\\w\\d]{16,})\\b.*/"
            ]
          }
        ]
      }
    }
  ]
}

```

### Using filePathGlobs

You can use `filePathGlobs` to match against file paths using glob patterns:

```json
{
  "rules": [
    {
      "id": "@secretlint/secretlint-rule-pattern",
      "options": {
        "patterns": [
          {
            "name": "env files",
            "filePathGlobs": ["**/.env", "**/.env.*"]
          },
          {
            "name": "AWS credentials in env files",
            "filePathGlobs": ["**/.env*"],
            "patterns": [
              "/aws_access_key_id\\s*=\\s*\\S+/i",
              "/aws_secret_access_key\\s*=\\s*\\S+/i"
            ]
          },
          {
            "name": "private keys",
            "filePathGlobs": ["**/*.pem", "**/*.key"],
            "patterns": [
              "/BEGIN (RSA |EC )?PRIVATE KEY/"
            ]
          }
        ]
      }
    }
  ]
}
```

- When only `filePathGlobs` is specified, the rule reports if the file path matches any of the glob patterns
- When only `patterns` is specified, the rule reports if the file content matches any of the regex patterns
- When both are specified, the rule reports only if both the file path matches the glob AND the content matches any of the patterns

### Using keywords

secretlint runs a pattern only on the files that contain one of its keywords, as it does for the built-in rules.
Without `keywords`, secretlint finds them in the patterns: for example, `/password\s*=\s*\S+/i` gets the keyword `password`.
When no keyword is found, such as for `/[0-9a-f]{64}/`, the pattern runs on every file. Write `keywords` to make it faster:

```json
{
  "rules": [
    {
      "id": "@secretlint/secretlint-rule-pattern",
      "options": {
        "patterns": [
          {
            "name": "internal token",
            "patterns": ["/itk_[a-z0-9]{32}/"],
            "keywords": ["itk_"]
          }
        ]
      }
    }
  ]
}
```

- A keyword can have any character, such as `パスワード`. The case is ignored only for ASCII letters: `é` does not find `É`.
- A keyword has 3 or more characters. A character that is not ASCII counts as its UTF-8 bytes, so `鍵` counts as 3 and is long enough. A shorter one is in almost every file, so it is an error. Use a longer keyword, or [write what follows it](#a-keyword-that-is-short-or-common).
- Every match of the patterns must contain one of the keywords. A match without one is not reported.
- `"keywords": []` runs the patterns on every file.
- Write `keywords` only when secretlint finds none, or to give a better one. With the keywords that secretlint finds, it can check a single-line pattern only on the lines that have a keyword. With your own `keywords`, it runs the pattern on the whole file.
- `secretlint --profile` shows a pattern that runs on every file as `<name> (no keywords)`.
- A keyword finds only its own characters, so a pattern with the `i` flag can miss a match that uses another letter in place of a letter of the keyword. secretlint adds the `u` flag to every pattern, and with `iu`, `k` also matches the Kelvin sign `K` (U+212A) and `s` also matches the long s `ſ` (U+017F). For example, `/token=\w+/i` gets the keyword `token=`, and `to\u212Aen=abc123` (written with the Kelvin sign) is not reported, because it does not contain `token=`. Another `token=` in the file does not always change this, because most patterns are checked only on the lines that have the keyword. To also find such text, write the keyword with that letter, such as `"keywords": ["token=", "to\u212Aen="]`, or run the pattern on every file with `"keywords": []`.

#### A keyword that is short or common

A short keyword such as `00` is in most files, so it does not tell where the secret can be, and it is an error without a guard.
For such a keyword, write the characters that follow it as a guard: `{ "keyword": ..., "after": ... }`.
secretlint finds the keyword only where the guard is met.

```json
{
  "name": "internal key",
  "patterns": ["/00[A-Za-z0-9_-]{40}/"],
  "keywords": [{ "keyword": "00", "after": "[A-Za-z0-9_-]{40,}" }]
}
```

- `after` is one set of ASCII characters and one least count: `[...]` and `{n,}`. `n` is from 1 to 255. The keyword and `n` characters are 3 or more characters together.
- In the set, write characters and ranges such as `a-z`. Write `\` only before `\` and `]`, and write a `-` as the last item.
- The keyword is matched case-insensitively, and the set is compared as it is written: `[a-f0-9]` does not have `A`.
- The syntax is strict. Other forms, such as `{40}`, `{32,40}`, `+`, `\d`, and `[^...]`, are an error, and the error tells the supported form.
- Every match of the patterns that contains the keyword must have the characters that meet the guard after it. Otherwise the match is not reported.
- `secretlint --profile` shows how many places of the keyword were found, and how many met the guard.

## MessageIDs

### Pattern
> found matching {{pattern.name}}: {{CREDENTIAL}}

Disallow to use specified RegEx patterns from SecretLint config.

## Options

### `allows`

A global list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string) that are allowed across all patterns. Each pattern can additionally define its own `allows` list to allow values only for that specific pattern.

```json
{
  "rules": [
    {
      "id": "@secretlint/secretlint-rule-pattern",
      "options": {
        "allows": ["/^test-/"],
        "patterns": [
          {
            "name": "password=",
            "patterns": ["/password\\s*=\\s*(?<password>[\\w\\d]{1,256})\\b.*/gi"],
            "allows": ["/^dummy-/"]
          },
          {
            "name": "apikey=",
            "patterns": ["/apikey\\s*=\\s*(?<apikey>[\\w\\d]{8,})\\b.*/gi"]
          }
        ]
      }
    }
  ]
}
```

In this example:
- `test-*` values are allowed globally for all patterns
- `dummy-*` values are allowed only for the `password=` pattern, but still flagged for `apikey=`

### `patterns`

Array of pattern configurations. Each pattern can have:

- `name: string` - Name of the pattern (required)
- `patterns?: string[]` - Array of RegExp-like strings to match against file content
- `pattern?: string` - **[DEPRECATED]** Single RegExp-like string to match against file content (use `patterns` instead)
- `filePathGlobs?: string[]` - Array of glob patterns to match against file paths
- `keywords?: (string | { keyword: string; after: string })[]` - Keywords for pre-filtering. See [Using keywords](#using-keywords)
- `allows?: string[]` - Per-pattern allow list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string), applied in addition to the global `allows`

### Deprecated options

The `pattern` field (singular) is still supported but deprecated. Use `patterns` array instead:

```json
{
  "rules": [
    {
      "id": "@secretlint/secretlint-rule-pattern",
      "options": {
        "patterns": [
          {
            "name": "password",
            "pattern": "/password\\s*=\\s*(?<password>[\\w\\d!@#$%^&(){}\\[\\]:\";'<>,.?\/~`_+-=|]{1,256})\\b.*/"
          }
        ]
      }
    }
  ]
}
```
