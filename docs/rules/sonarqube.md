# @secretlint/secretlint-rule-sonarqube

A rule for detecting [SonarQube](https://www.sonarsource.com/products/sonarqube/) tokens in your code.

This rule is built into secretlint (`@secretlint/core`), so you do not need to install a package for it.
This rule is in [@secretlint/secretlint-rule-preset-canary](./preset-canary.md), and is not in [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md) yet.

## Usage

Via `.secretlintrc.json`

```json
{
    "rules": [
        {
            "id": "@secretlint/secretlint-rule-sonarqube"
        }
    ]
}
```

## MessageIDs

### SONARQUBE_TOKEN

SonarQube token is detected. The token is `squ_` (user), `sqp_` (project analysis), or `sqa_` (global analysis) followed by 40 hexadecimal characters.

**NG** examples:

```
sqp_0000000000000000000000000000000000000000
```

## Options

- `allows: string[]`
    - Allows a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string)

## References

- [SonarQube Docs: Managing your tokens](https://docs.sonarsource.com/sonarqube-server/latest/user-guide/managing-tokens/)
- [SonarQube: test of the token generator](https://github.com/SonarSource/sonarqube/blob/master/server/sonar-webserver-auth/src/test/java/org/sonar/server/usertoken/TokenGeneratorImplTest.java)
