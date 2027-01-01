# Generic secret detection

[日本語](requirements.ja.md)

## About this document

Generic secret detection reports secrets that have no distinct format, such as a fixed prefix.
The value alone does not tell that it is a secret, so these secrets are divided into two kinds by what the decision is based on, and each kind is either reported by default or not.

- **Secret decided by its place:** A known notation has a field for a secret. An example is the password field of `https://<user>:<password>@<host>`.
- **Secret decided by its context:** Only the text around the value tells whether it is a secret. An example is a long random hexadecimal number written to a variable named `QUEENBEE_API_TOKEN`. This document calls such a value a generic key.

The parent Product is [Secretlint](../../product.md).

### Scope

- Whether secrets decided by their place, and secrets decided by their context, are reported by default
- The values that no rule for secrets decided by their place reports
- The rule that reports generic keys, and how to enable it
- How to suppress a false positive of a generic key

### Out of scope

- Secrets whose format alone tells their kind, such as API keys with a prefix and private keys in the PEM format. [Rules and presets](../rules-and-presets/requirements.md) covers them.
- The options of each rule and the list of the notations it detects. The documentation of each rule covers them.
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

| Basis of the decision | Example | Default |
| --- | --- | --- |
| Format of the value | API key with a prefix, private key in the PEM format | Reported |
| Place of the value | Basic authentication URL, database connection URL | Reported, except for harmless values |
| Context around the value | Generic key | Not reported. The user enables it |

Only secrets that cause almost no false positives without any configuration are reported by default. A generic key is a guess from the name of a variable and the randomness of the value, so real keys and false positives can not be fully separated.

##### Presets

The generic key rule is in neither the recommended preset nor the canary preset. The canary preset is for trying the rules that go into the recommended preset next, and the generic key rule is not planned to go there.

### Detection of secrets decided by their place

**Overview:** Report a value written in a place for a secret, such as the password field of a URL.

**Input:** The content of a file.

**Output:** A message that shows the URL with the value.

#### Applicable conditions

##### Common exclusions

The rules for secrets decided by their place use the same criteria in every notation, and do not report these values. If the criteria were different for each notation, the same value would be reported in one and not in another, and users could not explain why.

- Hosts that are used only inside the machine or the network of containers, such as `localhost`, `127.0.0.1`, and the service names of Docker Compose.
- Domains reserved for examples, such as `example.com`.
- References to variables and values to be replaced, such as `${PASSWORD}` and `<password>`.
- A password that is the same as the user name.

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
- A value that another rule reports. A message of a rule that knows the kind of the secret makes it easier for the user to decide what to do next.

##### How to enable the rule

- The rule is enabled by writing its rule id in the configuration file.
- `secretlint --init` writes the generic key rule to the configuration file it creates, together with the preset. A person who creates a configuration file is going to keep using Secretlint in development, so they can look at the reports and act on them.
- Existing configuration files are not changed. The migration guide and the documentation of the rule tell how to enable it.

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
- **Severity:** `error` stops a commit, and `warning` is easy to miss because the command does not fail. In the interim, it is `error`. This is revisited after the false positives are measured.
- **Target of the false positives:** It is decided after a prototype is measured on public repositories.
- **Rule id:** In the interim, it is `@secretlint/secretlint-rule-generic-key`. It is hard to change after it is published, so it is decided before the release.
- **JWT:** Tokens that can be public and tokens that are secret have the same form. In the interim, a JWT is not reported even under a name that means a secret. Whether the generic key rule includes it or another rule has it is decided together with the false positives.
- **More notations:** The connection URLs of Redis and AMQP and the `Authorization: Basic` header are also secrets decided by their place. In the interim, they are not reported. Each one is decided after its false positives are measured.
