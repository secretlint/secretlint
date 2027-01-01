# Generic secret detection

[日本語](requirements.ja.md)

## About this document

Generic secret detection reports secrets that have no distinct format, such as a fixed prefix.
The value alone does not tell that it is a secret, so these secrets are divided into two kinds by what gives the clue, and each kind is either reported by default or not.

- **Credentials in a specific context:** The value is written in a place that is defined to hold a secret. An example is the password of `https://<user>:<password>@<host>`.
- **Generic keys:** The value itself looks like a secret in a generic way, such as a random string. Hashes and other values look the same, so the name of the variable or the key that has the value is also a clue. An example is a long random hexadecimal number written to a variable named `QUEENBEE_API_TOKEN`.

The parent Product is [Secretlint](../../product.md).

### Scope

- The criteria that divide secrets into three by the basis of the decision, and the default of each kind
- The kinds of credentials in a specific context that are reported, and the values that none of the rules for them reports
- The rule that reports generic keys, and how to enable it
- How to suppress a false positive of a generic key

### Out of scope

- Detection of secrets with a distinct format, such as API keys with a prefix, private keys in the PEM format, and JWKs with a private key. The classification table lists them, but [Rules and presets](../rules-and-presets/requirements.md) covers the conditions of their detection.
- Detection of JWTs, because tokens that can be public and tokens that are secret can not be told apart.
- The options of each rule and the detailed conditions of each notation. The documentation of each rule covers them.
- Patterns that users define themselves. `@secretlint/secretlint-rule-pattern` detects them, and [Rules and presets](../rules-and-presets/requirements.md) covers it.
- Checking whether a found value still works. Secretlint does not send a found value over the network.

## User stories

### Notice a password written in a URL

As a developer, I want to avoid committing a real password in the password field of a URL so that I notice it without adding any configuration.

**Acceptance criteria:**

Scenario: When a URL to an external host has a password, it is reported even without a configuration file

- Given: There is no configuration file, and a file has a connection URL to a host on the internet with a random string as the password.
- When: The developer lints the file.
- Then: The result has a message about the URL, and the exit status is 1.

Scenario: When a URL is used only inside the machine, it is not reported

- Given: A file has a URL with a password whose host is `localhost` or `127.0.0.1`.
- When: The developer lints the file.
- Then: The result has no message about the URL, for both an HTTP URL and a database connection URL.

Scenario: When a URL is written as an example, it is not reported

- Given: A document has a URL with a password whose host is `example.com`.
- When: The developer lints the file.
- Then: The result has no message about the URL, for both an HTTP URL and a database connection URL.

### Notice an in-house key without a format during development

As a developer, I want to notice a key without a distinct format, such as a token of an in-house service, before I commit it, because the rules for each service do not find such a key.

**Acceptance criteria:**

Scenario: When the generic key rule is enabled and a name that means a secret has a random value, it is reported

- Given: The configuration file enables the generic key rule, and a file assigns a long random hexadecimal number to a variable named `API_TOKEN`.
- When: The developer lints the file.
- Then: The result has a message with the range of the value. The message explains what in the name and the value caused the report, and links to the documentation of the rule.

Scenario: When a key is written as the default value of an environment variable, it is also reported

- Given: The generic key rule is enabled, and a file has a key as the value for a missing environment variable, as in `ENV.fetch("QUEENBEE_API_TOKEN") { "<long random hexadecimal number>" }`.
- When: The developer lints the file.
- Then: The result has a message about the value.

Scenario: When the value is read from an environment variable, it is not reported

- Given: The generic key rule is enabled, and a file has `const apiToken = process.env.API_TOKEN`.
- When: The developer lints the file.
- Then: The result has no message of the generic key rule.

Scenario: When a name that does not mean a secret has a random value, it is not reported

- Given: The generic key rule is enabled, and a file has a long hash as the `integrity` of a lock file or under the name `commit`.
- When: The developer lints the file.
- Then: The result has no message of the generic key rule.

Scenario: When another rule also reports the same value, there is one message

- Given: The generic key rule and the recommended preset are enabled, and a file assigns a GitHub token to a variable named `GITHUB_TOKEN`.
- When: The developer lints the file.
- Then: The result has a message of `@secretlint/secretlint-rule-github`, and no message of the generic key rule about the same value.

### Start to detect generic keys when Secretlint is added to a project

As a developer who adds Secretlint to a project, I want to start using the generic key rule during development without knowing that it exists, because a rule that I have to find and write by its id stays unused.

**Acceptance criteria:**

Scenario: When `secretlint --init` is run, the configuration file has the generic key rule

- Given: A project has no configuration file.
- When: The developer runs `secretlint --init`.
- Then: The created configuration file has an entry for the preset and an entry for the generic key rule. The developer can disable the rule by only removing its entry.

Scenario: When there is no configuration file, a generic key is not reported

- Given: There is no configuration file, and a file has a generic key.
- When: The developer lints the file.
- Then: The result has no message of the generic key rule.

Scenario: When the configuration file already exists, a generic key is not reported after an update of Secretlint

- Given: There is a configuration file with only the recommended preset, and a file with a generic key.
- When: The developer updates Secretlint to a version that has the generic key rule, and lints without changing the configuration file.
- Then: The result has no message of the generic key rule.

### Suppress a false positive of a generic key

As a developer, I want to exclude only the value when a value that is not a secret is reported as a generic key, because disabling the whole rule also hides real keys.

**Acceptance criteria:**

Scenario: When a value is in `allows`, only that value is not reported

- Given: Two values were reported as generic keys, and one of them is now in the `allows` of the generic key rule in the configuration file.
- When: The developer lints the same file.
- Then: There is no message about the value in `allows`, and there is a message about the other value.

Scenario: When a key is written in a directory for tests, it is also reported

- Given: The generic key rule is enabled, and a file in `test/` has a generic key.
- When: The developer lints the file.
- Then: The result has a message about the value. The developer can exclude files from the lint by writing them in `.secretlintignore`.

## KPIs

### False positives of the generic key rule

- **Current value:** None, because the rule is new.
- **Target value:** Undecided. See [Open questions](#open-questions). The target of the recommended preset does not apply.
- **Measurement method:** Lint public repositories and count the reports of values that are not secrets.
- **Measurement period:** Before the rule is released, and when the conditions that the rule uses change.

## Functional requirements

### What is reported by default

**Overview:** Secrets are divided by what the decision is based on, and this decides whether they are reported by default.

**Input:** The content of a file and the configuration file.

**Output:** The secrets reported when there is no configuration file, and when only the recommended preset is used.

#### Applicable conditions

##### Basis of the decision and default

- **Distinct format:** The value itself tells for certain that it is a secret of the kind.
- **Specific context:** The value is written in a place that is defined to hold a secret.
- **Generic format:** The value itself looks like a secret in a generic way.

| Basis of the decision | Example | Default |
| --- | --- | --- |
| Distinct format | API key with a prefix, private key in the PEM format | Reported |
| Specific context | Basic authentication URL, database connection URL | Reported, except for harmless values |
| Generic format | Generic key, such as a random string assigned to `API_TOKEN` | Not reported. The user enables it |

##### Classification of each kind

| Kind | Basis of the decision | Default |
| --- | --- | --- |
| API key with a prefix | Distinct format | Reported |
| Private key in the PEM format | Distinct format | Reported |
| JWK with a private key | Distinct format | Starts in the canary preset, as [Rules and presets](../rules-and-presets/requirements.md) says |
| Basic authentication URL | Specific context | Reported |
| Connection URL of MongoDB, MySQL, and PostgreSQL | Specific context | Reported |
| Connection URL of Redis, AMQP, and SQL Server | Specific context | Reported |
| Database connection string that is not a URL, such as `Server=...;Password=...` | Specific context | Reported |
| `Authorization: Basic` header | Specific context | Undecided |
| Generic key: a random value under a name such as `API_TOKEN` | Generic format | Not reported. The user enables it |
| JWT | Generic format | Not reported |
| JWKS with only public keys | Made to be public | Not reported |

An undecided kind is not reported until it is decided. See [Open questions](#open-questions).

##### Why a guess is not reported by default

Only secrets that cause almost no false positives without any configuration are reported by default. With a guess from the name of a variable and the randomness of the value, real keys and false positives can not be fully separated.

##### Presets

The generic key rule is in neither the recommended preset nor the canary preset. The canary preset is for trying the rules that go into the recommended preset next, and the generic key rule is not planned to go there.

### Detection of credentials in a specific context

**Overview:** Report a value written in the position of the password, such as in a URL or a connection string.

**Input:** The content of a file.

**Output:** A message that shows the URL or the connection string with the value.

#### Applicable conditions

##### Common exclusions

The rules for credentials in a specific context use the same criteria in every notation, and do not report these values. If the criteria were different for each notation, the same value would be reported in one and not in another, and users could not explain why.

- Hosts that are used only inside the machine or the network of containers, such as `localhost`, `127.0.0.1`, and the service names of Docker Compose.
- Domains reserved for examples, such as `example.com`.
- References to variables and values to be replaced, such as `${PASSWORD}` and `<password>`.
- A password that is the same as the user name.

##### Connection URLs and connection strings

The connection URLs of Redis, AMQP, and SQL Server are treated in the same way as those of MongoDB, MySQL, and PostgreSQL, because the password is in the same position.

A database connection string that is not a URL, such as `Server=...;Password=...`, is also treated in the same way. `Password=` alone is not enough: it is reported only when it is written together with the item for the server.

Both are added after the false positives are checked on public repositories.

##### Characters of a password

Every character that the notation allows in a password is supported, including symbols. A password is not missed only because it has a symbol.

### Detection of generic keys

**Overview:** Report a value that looks random and is written to a name that means a secret.

**Input:** The content of a file and the options of the rule.

**Output:** A message that shows the range of the value and the reason for the report.

#### Applicable conditions

##### Reported values

A value is reported only when both the name and the value meet the conditions.

- **Name:** The name of the variable, key, or argument that has the value means a secret, such as `token`, `secret`, and `api_key`.
- **Value:** It is a string written directly in the code or the data, and it looks randomly generated.

##### Values that are not reported

- An expression that reads the value from an environment variable or another source
- A placeholder, and a value made of words
- A value under a name that means a public value, such as `PUBLIC_KEY`
- A JWT. Tokens that can be public and tokens that are secret have the same form, and some are already expired, so a report does not help the user decide what to do.
- A value that another rule reports. A message of a rule that knows the kind of the secret makes it easier for the user to decide what to do next.

##### How to enable the rule

- The rule is enabled by writing its rule id, `@secretlint/secretlint-rule-generic-key`, in the configuration file.
- `secretlint --init` writes the generic key rule to the configuration file it creates, together with the preset. A person who creates a configuration file is going to keep using Secretlint in development, so they can look at the reports and act on them.
- Existing configuration files are not changed. The migration guide and the documentation of the rule tell how to enable it.

##### Severity

The severity is `error`, because with `warning` the command does not fail and the report is easy to miss. When the false positives turn out to be too many for `error`, the rule is not added, instead of being lowered to `warning`.

##### Speed

The lint does not get slower while the generic key rule is disabled. The time that it adds when it is enabled is checked with [Change comparison](../change-comparison/requirements.md).

#### Exceptional behavior

##### No name that means a secret

A value without a name that means a secret is not reported, even when it looks random. Some secrets are missed, but not reporting hashes and identifiers has priority. When an in-house key has a known form, `@secretlint/secretlint-rule-pattern` can detect it.

## Data requirements

### Required data

- **Names that mean a secret:** The list of words used to guess that a value is a secret. The rule has it.
- **Allowed values:** The values that the user decided are not secrets. They are written in `allows` of the configuration file.

### Relationships

Allowed values suppress only the reports of the generic key rule. They do not change the reports of other rules.

### Personal information

None. A reported value can be a secret such as a password. Hiding the value is a part of the feature that masks secrets in the results.

## External service dependencies

None. The decision uses only the content of the file.

## Security considerations

- The value of a generic key is masked in messages by default, in the same way as other secrets.
- A value is not sent outside to check whether it works.
- No report does not mean that there is no secret. The documentation of the rule explains that there are notations it can not find.

## Open questions

The maintainer decides all of them. Until then, the interim treatment applies.

- **Whether `--init` enables the rule:** When users have to write the rule id themselves, only those who know the rule use it. In the interim, `--init` writes it. This is revisited after the false positives are measured.
- **Target of the false positives:** It is decided after a prototype is measured on public repositories.
- **`Authorization: Basic` header:** It is a credential in a specific context. In the interim, it is not reported. If it is added, only a value written directly is reported, and a value built from variables is not. Unlike a URL, the host may not be near the value, so values for examples and tests can not be excluded by their host. Whether to add it is decided after its false positives are measured.
