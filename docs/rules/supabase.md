# @secretlint/secretlint-rule-supabase

A rule for detecting [Supabase](https://supabase.com/) personal access tokens and secret keys in your code.

This rule is built into secretlint (`@secretlint/core`), so you do not need to install a package for it.
This rule is in [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md).

## Usage

Via `.secretlintrc.json`

```json
{
    "rules": [
        {
            "id": "@secretlint/secretlint-rule-supabase"
        }
    ]
}
```

## MessageIDs

### SUPABASE_PERSONAL_ACCESS_TOKEN

Supabase personal access token is detected. The token is `sbp_`, `sbp_oauth_`, or `sbp_v0_` followed by 40 lowercase hexadecimal characters.

**NG** examples (`****` is the rest of the token):

```
sbp_oauth_****
```

### SUPABASE_SECRET_KEY

Supabase secret key is detected. The key is `sb_secret_` followed by 31 characters.
A publishable key (`sb_publishable_`) is safe to share, so this rule does not report it.
The secret key of the local development stack of Supabase CLI is the same for everyone, so this rule does not report it.

**NG** examples (`****` is the rest of the token):

```
sb_secret_****
```

## Options

- `allows: string[]`
    - Allows a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string)

## References

- [Supabase Docs: Understanding API keys](https://supabase.com/docs/guides/getting-started/api-keys)
- [Supabase CLI: access token validator](https://github.com/supabase/cli/blob/main/apps/cli/src/auth/access-token.ts)
