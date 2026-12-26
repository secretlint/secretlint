# @secretlint/secretlint-rule-docker

A secretlint rule for Docker access tokens.

Detects Docker Personal Access Tokens (PATs) that use the `dckr_pat_` prefix, and Organization Access Tokens (OATs) that use the `dckr_oat_` prefix.

This rule is built into secretlint (`@secretlint/core`), so you do not need to install a package for it.
This rule is in [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md).

## MessageIDs

### DOCKER_PERSONAL_ACCESS_TOKEN

> found Docker Personal Access Token: {{TOKEN}}

Detects Docker PATs with the format `dckr_pat_` followed by 27 alphanumeric, underscore, or hyphen characters.

### DOCKER_ORGANIZATION_ACCESS_TOKEN

> found Docker Organization Access Token: {{TOKEN}}

Detects Docker OATs with the format `dckr_oat_` followed by 27 to 32 alphanumeric, underscore, or hyphen characters.

### DOCKER_SWARM_UNLOCK_KEY

> found Docker Swarm unlock key: {{KEY}}

Detects unlock keys of Docker Swarm with the format `SWMKEY-1-` followed by 43 characters of Base64. The examples in the official documents are not reported.

## Options

- `allows: string[]`
    - Allows a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string)

## References

- [Docker Organization access tokens documentation](https://docs.docker.com/enterprise/security/access-tokens/)
- [Docker Hub API reference](https://docs.docker.com/reference/api/hub/latest/)
- [Docker Access Tokens documentation](https://docs.docker.com/security/access-tokens/)
- [GitHub Secret Scanning: supported patterns](https://docs.github.com/en/code-security/secret-scanning/introduction/supported-secret-scanning-patterns)
- [TruffleHog dockerhub v2 detector](https://github.com/trufflesecurity/trufflehog/blob/main/pkg/detectors/dockerhub/v2/dockerhub.go)
- [Docker Docs: Lock your swarm to protect its encryption key](https://docs.docker.com/engine/swarm/swarm_manager_locking/)
