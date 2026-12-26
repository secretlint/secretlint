# @secretlint/secretlint-rule-gitlab

A secretlint rule for GitLab tokens.

This rule is built into secretlint (`@secretlint/core`), so you do not need to install a package for it.
This rule is in [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md).

## Usage

Via `.secretlintrc.json`(Recommended)

```json
{
    "rules": [
        {
            "id": "@secretlint/secretlint-rule-gitlab"
        }
    ]
}
```

## MessageIDs

### GITLAB_PERSONAL_ACCESS_TOKEN

> found GitLab Personal Access Token: {{KEY}}

Disallow writing a GitLab Personal Access Token.

A GitLab Personal Access Token begins with the `glpat-` prefix.

- [GitLab Docs: Token prefixes](https://docs.gitlab.com/security/tokens/)
- [GitHub Docs: Supported secret scanning patterns](https://docs.github.com/en/code-security/secret-scanning/introduction/supported-secret-scanning-patterns)

### Other GitLab tokens

This rule also reports these tokens. A routable token has a payload, a `.`, and a checksum after the prefix.

| MessageID | Token | Format |
|---|---|---|
| `GITLAB_OAUTH_APPLICATION_SECRET` | GitLab OAuth Application Secret | `gloas-` and 64 characters |
| `GITLAB_DEPLOY_TOKEN` | GitLab Deploy Token | `gldt-` and 20 characters |
| `GITLAB_RUNNER_AUTHENTICATION_TOKEN` | GitLab Runner Authentication Token | `glrt-` or `glrtr-`, an optional runner type such as `t1_`, and 20 characters or a routable token |
| `GITLAB_CI_JOB_TOKEN` | GitLab CI/CD Job Token | `glcbt-`, a partition ID, `_`, and 20 characters |
| `GITLAB_PIPELINE_TRIGGER_TOKEN` | GitLab Pipeline Trigger Token | `glptt-` and 40 hexadecimal characters or 20 characters |
| `GITLAB_FEED_TOKEN` | GitLab Feed Token | `glft-` and 20 characters, or 64 hexadecimal characters, `-`, and a user ID |
| `GITLAB_INCOMING_MAIL_TOKEN` | GitLab Incoming Mail Token | `glimt-` and 23 to 25 characters |
| `GITLAB_AGENT_TOKEN` | GitLab Agent for Kubernetes Token | `glagent-` and 50 characters or a routable token |
| `GITLAB_SCIM_TOKEN` | GitLab SCIM Token | `glsoat-` and 20 characters |
| `GITLAB_FEATURE_FLAGS_CLIENT_TOKEN` | GitLab Feature Flags Client Token | `glffct-` and 20 characters |

A prefix that a GitLab instance adds before these prefixes, such as `example-gldt-`, is allowed.

- [GitLab Docs: Token prefixes](https://docs.gitlab.com/security/tokens/#token-prefixes)
- [GitLab: patterns that GitLab warns about](https://gitlab.com/gitlab-org/gitlab/-/blob/master/app/assets/javascripts/lib/utils/secret_detection_patterns.js)
- [GitLab: generator of the routable tokens](https://gitlab.com/gitlab-org/gitlab/-/blob/master/lib/authn/token_field/generator/routable_token.rb)

## Options

- `allows: string[]`
    - Allows a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string)
