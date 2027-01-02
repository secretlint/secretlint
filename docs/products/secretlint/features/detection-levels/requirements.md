# Detection levels

[日本語](requirements.ja.md)

## About this document

Detection levels divide what Secretlint detects into three, by what tells that a value is a secret.
The higher the number of the level is, the less certain the decision is, and the more likely false positives are. The level decides whether a secret is reported by default.

- **Level 1, distinct format:** The value itself tells for certain that it is a secret of the kind. An example is an API key with a fixed prefix.
- **Level 2, specific context:** The value is written in a place that is defined to hold a secret. An example is the password of `https://<user>:<password>@<host>`.
- **Level 3, generic format:** The value itself looks like a secret in a generic way, such as a random string. Hashes and other values look the same, so the name of the variable or the key that has the value is also a clue. An example is a long random hexadecimal number written to a variable named `QUEENBEE_API_TOKEN`. Such a value is called a generic key.

The parent Product is [Secretlint](../../product.md).

### Scope

- The criteria of the three levels, and the default of each level
- The level of each kind of secret
- The kinds of level 2 that are reported, and the values that none of the rules for them reports
- The rule that reports generic keys, and how to enable it
- The files that the generic key rule excludes by default, and how to include them
- How to suppress a false positive of a generic key

### Out of scope

- The conditions of detection in level 1. [Rules and presets](../rules-and-presets/requirements.md) covers the conditions to add a rule for each service, and the presets.
- Detection of JWTs and the `Authorization` header (`Basic` and `Bearer`). The functional requirements have the reasons.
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

### Notice a key without a distinct format during development

As a developer, I want to notice a key without a distinct format before I commit it, because the rules for each service do not find such a key. Examples are an API key of an external service that issues keys without a recognizable form, and a token of a service that we made ourselves.

**Acceptance criteria:**

Scenario: When the generic key rule is enabled and a name that means a secret has a random value, it is reported

- Given: The configuration file enables the generic key rule, and a file assigns a long random hexadecimal number to a variable named `API_TOKEN`.
- When: The developer lints the file.
- Then: The result has a message with the range of the value. From the message alone, the developer can tell that it was reported because a long hexadecimal number is written directly to a variable named `API_TOKEN`. The message does not show the value itself.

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

Scenario: When a key is written in a test file, it is not reported by default

- Given: The generic key rule is enabled, and a file in `test/` has a generic key.
- When: The developer lints the file.
- Then: The result has no message of the generic key rule.

Scenario: When an option includes the excluded files, a key in them is reported

- Given: The generic key rule is enabled, and the configuration file has the option that includes test files. A file in `test/` has a generic key.
- When: The developer lints the file.
- Then: The result has a message about the value.

Scenario: When a key is written in the configuration of a development environment, it is reported

- Given: The generic key rule is enabled, and `.env.development` has a generic key.
- When: The developer lints the file.
- Then: The result has a message about the value.

Scenario: When a test file has a key with a distinct format, it is reported as before

- Given: The generic key rule and the recommended preset are enabled, and a file in `test/` has a private key in the PEM format.
- When: The developer lints the file.
- Then: The result has a message of `@secretlint/secretlint-rule-privatekey`.

## KPIs

### False positives of the generic key rule

- **Current value:** None, because the rule is new.
- **Target value:** Both of the following are met. The same targets apply when `--init` enables the rule.
  - **Share of repositories:** At most 3% of the checked repositories have one or more false positives. This shows how often false positives trouble a person who enables the rule.
  - **Share of reports:** At most 10% of the reports are false positives. This shows how far the reports can be trusted.
- **Measurement method:** Lint public repositories, and count the reports of values that are clearly not secrets as false positives. When the value and its context do not tell whether it is real, it is not counted as a false positive. The same value in the same repository counts once. When a condition for exclusion is added, the number of values that look real and are no longer reported is also compared before and after. Missed secrets are not a target, because the values that are not reported can not all be known, and a criterion is hard to set. The [list of examples with known answers](#list-of-examples-for-the-generic-key-rule) is used instead.
- **Measurement period:** Before the rule is released, and when the conditions that the rule uses change.

### List of examples for the generic key rule

- **Current value:** None, because the rule is new.
- **Target value:** In a list of examples with known answers, every example that must be reported is reported, and no example that must not be reported is reported.
- **Measurement method:** Tests lint the examples in the list every time. The examples that must be reported reproduce the ways of writing in published incidents, and the places where keys are often written. The examples that must not be reported reproduce the causes of false positives, such as made-up values, samples, and values that may be public. Every value is made up, and the list contains no real secret. When a new condition for exclusion stops the report of even one example that must be reported, the condition is not added. When a new incident is published and its way of writing is known, an example is added to the list. This measure does not show missed secrets that are written in ways the list does not have.
- **Measurement period:** Every time the code of the rule changes.

## Functional requirements

### Levels and their default

**Overview:** Secrets are divided into three levels by what the decision is based on, and the level decides whether they are reported by default.

**Input:** The content of a file and the configuration file.

**Output:** The secrets reported when there is no configuration file, and when only the recommended preset is used.

#### Applicable conditions

##### Default of each level

| Level | Example | Default |
| --- | --- | --- |
| 1 Distinct format | API key with a prefix, private key in the PEM format | Reported |
| 2 Specific context | Basic authentication URL, database connection URL | Reported, except for harmless values |
| 3 Generic format | Generic key, such as a random string assigned to `API_TOKEN` | Not reported. The user enables it |

##### Level of each kind

| Kind | Level | Default |
| --- | --- | --- |
| API key with a prefix | 1 Distinct format | Reported |
| Private key in the PEM format | 1 Distinct format | Reported |
| JWK with a private key | 1 Distinct format | Reported |
| Basic authentication URL | 2 Specific context | Reported |
| Connection URL of MongoDB, MySQL, and PostgreSQL | 2 Specific context | Reported |
| Connection URL of Redis, AMQP, and SQL Server | 2 Specific context | Reported |
| Database connection string that is not a URL, such as `Server=...;Password=...` | 2 Specific context | Reported |
| `Authorization` header (`Basic` and `Bearer`) | 2 Specific context | Not reported |
| Generic key: a random value under a name such as `API_TOKEN` | 3 Generic format | Not reported. The user enables it |
| JWT | 3 Generic format | Not reported |
| JWKS with only public keys | None, because it is made to be public | Not reported |

##### Why a guess is not reported by default

Only secrets that cause almost no false positives without any configuration are reported by default. With a guess from the name of a variable and the form of the value, real keys and false positives can not be fully separated.

##### Presets

The generic key rule is in neither the recommended preset nor the canary preset. The canary preset is for trying the rules that go into the recommended preset next, and the generic key rule is not planned to go there.

### Level 2: Detection in a specific context

**Overview:** Report a value written in the position of the password, such as in a URL or a connection string.

**Input:** The content of a file.

**Output:** A message that shows the URL or the connection string with the value.

#### Applicable conditions

##### Common exclusions

The rules of level 2 use the same criteria in every notation, and do not report these values. If the criteria were different for each notation, the same value would be reported in one and not in another, and users could not explain why.

- Hosts that are used only inside the machine or the network of containers, such as `localhost`, `127.0.0.1`, and the service names of Docker Compose.
- Domains reserved for examples, such as `example.com`.
- References to variables and values to be replaced, such as `${PASSWORD}` and `<password>`.
- A password that is the same as the user name.

##### Connection URLs and connection strings

The connection URLs of Redis, AMQP, and SQL Server are treated in the same way as those of MongoDB, MySQL, and PostgreSQL, because the password is in the same position.

A database connection string that is not a URL, such as `Server=...;Password=...`, is also treated in the same way. `Password=` alone is not enough: it is reported only when it is written together with the item for the server.

Both are added after the false positives are checked on public repositories. They are reported by default, so the target for false positives of the recommended preset applies.

##### Contexts that are not reported

The `Authorization` header is a place for credentials, both with `Basic` and with `Bearer`, but it is not reported. The value is usually built from variables, and we expect that it is rarely written directly. Also, unlike a URL, the host may not be near the value, so values for examples and tests can not be excluded by their host. When the value after `Bearer` has a distinct format, a rule of level 1 reports it.

##### Characters of a password

Every character that the notation allows in a password is supported, including symbols. A password is not missed only because it has a symbol.

### Level 3: Detection of a generic format

**Overview:** Report a value that looks random and is written to a name that means a secret.

**Input:** The content and the path of a file, and the options of the rule.

**Output:** A message that shows the range of the value and the reason for the report.

#### Applicable conditions

##### Reported values

A value is reported only when both the name and the value meet the conditions.

- **Name:** The name of the variable, key, or argument that has the value means a secret, such as `token`, `secret`, and `api_key`.
- **Value:** It is a string written directly in the code or the data, and its length and its kinds of characters fit a fixed form of randomly generated values.

The decision is based on the context, such as an assignment to a variable, the default value of an environment variable, and an item of a configuration file, and on the fixed form of the value. It is not based on a probability, such as how random the value is (entropy). This lets users explain why a value is reported and why it is not.

##### Values that are not reported

- An expression that reads the value from an environment variable or another source
- A placeholder, and a value made of words
- A value under a name that means a public value, such as `PUBLIC_KEY`
- A JWT. A JWT is only a data format, so being a JWT does not mean being a secret. Tokens that can be public and tokens that are secret have the same form, and some are already expired, so a report does not help the user decide what to do. Detection that decodes a JWT and decides from its content is a separate feature, and is not covered here.
- A value that another rule reports. A message of a rule that knows the kind of the secret makes it easier for the user to decide what to do next.

##### Content of the report

Even a person who looks at the value of a generic key can hardly tell whether it is a secret. The report alone tells why the value was reported.

- **Reason:** It states three things, always in the same order: the kind of the place, how the value is written with the name that was the clue, and the form of the value. An example is "in a configuration file, the key `client_secret` is set directly to 40 letters and digits". A person who does not know code can understand the reason from the text.
- **Kind of the place:** It is one of an environment variable file, a configuration file, a test, a document or an example, and third-party code. When none of them applies, the text says "this file", and does not say that it is production code. For a file that an option includes again, it is the category that was included.
- **Certainty:** It states that the report is a guess from the name and the form of the value. This distinguishes it from a report of a distinct format.
- **What to do next:** It tells the user to revoke the value and move it out of the code if it is real, and to add it to the allowed values if it is not.
- **Value:** The value itself is masked by default, as in the other rules. The name that was the clue, and the length and the kinds of characters of the value, are not masked.
- **Information for machines:** The kind of the place and how the value is written can also be told apart in the JSON output.
- **Details:** The report links to the documentation of the rule. The documentation explains each kind of context, and the files excluded by default.

##### Files excluded by default

Values that exist are reported by default, and the user decides whether to exclude them. Values in the configuration of a development or local environment, and in a sample configuration such as `.env.example`, can also exist, so they are reported by default.

The files of these three categories are exceptions to this principle, and are excluded by default.

| Category | Example | Reason to exclude |
| --- | --- | --- |
| Tests | `*.test.ts`, `*_test.go`, `test/`, `.env.test` | The values are for checking behavior, and they practically do not exist |
| Documents and examples | `*.md`, `docs/`, `examples/` | Many values are made up for an explanation. Real values can be among them, but false positives would stand out in the reports |
| Third-party code | `vendor/`, `third_party/` | Other people made and distribute it, so the user can not fix the values |

- The category is decided by the names of the file and its directories. The names of test files follow the names that the test tools of each language define.
- The user can include each category again with an option.
- The exclusion applies only to the generic key rule. It does not change the reports of other rules.
- Build output made from the user's own code is not third-party code, because the user's own values can be published in it.

##### How to enable the rule

- The rule is enabled by writing its rule id, `@secretlint/secretlint-rule-generic-key`, in the configuration file.
- `secretlint --init` writes the generic key rule to the configuration file it creates, together with the preset. A person who creates a configuration file is going to keep using Secretlint in development, so they can look at the reports and act on them.
- Existing configuration files are not changed. The migration guide and the documentation of the rule tell how to enable it.

##### Severity

The severity is `error`, because with `warning` the command does not fail and the report is easy to miss. When the rule can not meet one of the [targets for false positives](#false-positives-of-the-generic-key-rule), it is not added, instead of being lowered to `warning`.

##### Speed

The lint does not get slower while the generic key rule is disabled. The time that it adds when it is enabled is checked with [Change comparison](../change-comparison/requirements.md).

#### Exceptional behavior

##### No name that means a secret

A value without a name that means a secret is not reported, even when it looks random. Some secrets are missed, but not reporting hashes and identifiers has priority. When a key of a service without a rule has a known form, `@secretlint/secretlint-rule-pattern` can detect it.

## Data requirements

### Required data

- **Names that mean a secret:** The list of words used to guess that a value is a secret. The rule has it.
- **Categories of files:** The lists of file names and directory names that tell tests, documents and examples, and third-party code.
- **Allowed values:** The values that the user decided are not secrets. They are written in `allows` of the configuration file.

### Relationships

Allowed values and the categories of files excluded by default suppress only the reports of the generic key rule. They do not change the reports of other rules.

### Personal information

None. A reported value can be a secret such as a password. Hiding the value is a part of the feature that masks secrets in the results.

## External service dependencies

None. The decision uses only the content and the path of the file.

## Security considerations

- The value of a generic key is masked in messages by default, in the same way as other secrets.
- A value is not sent outside to check whether it works.
- No report does not mean that there is no secret. The documentation of the rule explains that there are notations it can not find, and which files are excluded by default.

## Open questions

None.
