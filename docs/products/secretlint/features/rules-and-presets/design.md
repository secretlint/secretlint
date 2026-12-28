# Rules and rule presets design

[日本語](design.ja.md)

## About this document

This document describes how the built-in rules and presets of [Rules and rule presets](requirements.md) are built, tested, and distributed.
The parent Product is [Secretlint](../../product.md).

### Audience

People and agents who add or change a built-in rule or a built-in preset.

### Prerequisites

The rule interface of `@secretlint/types` (`SecretLintRuleCreator` and `SecretLintRulePresetCreator`), and the pnpm workspace of this repository.

### Outside this document

- How the configuration loader finds a rule from its rule id: [Configuration loading](../config-loading/requirements.md)
- How a custom rule is created and tested: [Custom rules](../custom-rules/requirements.md)
- How `@secretlint/core` runs rules (the lint plan and the scan of keywords)

## Implementation approach

The built-in rules and presets are part of `@secretlint/core`, together with the engine that runs them and their tests.
`@secretlint/core` has a table from rule id to rule, and the configuration loader looks up this table before it looks for a package.
The packages of the same names, which re-exported the rules from `@secretlint/core`, are removed.

Publishing a new npm package with trusted publishing takes manual steps: publish an empty package first, set up its trusted publisher on npm, and only then release the rule. Writing the code of a rule is not enough to publish it, so adding rules this way does not scale.
A built-in rule is a directory in `@secretlint/core`, so adding one needs no new package.

### Rule directories

A built-in rule lives in `packages/@secretlint/core/src/builtin/rules/<name>/`, and its main module exports `creator` and `messages`.
`creator.meta` has the rule id `@secretlint/secretlint-rule-<name>`, the type (`scanner` or `filter`), `recommended`, `supportedContentTypes`, and `docs.url`, which points to the documentation of the rule, `https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/<name>.md`.
`@secretlint/core` adds the message ID to `docs.url` to make the link of each message.
`recommended` is `true` only for a rule of `recommendedRules`. A test of `@secretlint/core` checks it for each rule of `builtinRules`, so that the value does not differ from the preset. `pnpm run gen:rule` writes `recommended: false`, because a new rule starts outside the recommended preset.

A rule that finds secrets with regular expressions declares `patterns`, and `@secretlint/core` runs them.
Other rules, such as the GCP rule, implement `create()` and report with `context.report()`. The patterns of the pattern rule come from its options; see [User-defined patterns](#user-defined-patterns).

The built-in rules do not import Node.js modules at the top level, so that `@secretlint/core` loads in a browser.
A small `basename` helper replaces `node:path`.
The GCP rule checks a `.p12` file from `contentBytes` of the source, without reading the file. For the MAC of the file, it imports `node:crypto` only when it is available, and uses Web Crypto otherwise.
The pattern rule matches file paths with `picomatch` in the way `micromatch` did, so `micromatch` is no longer a dependency.

### Dummy values

The core checks each match of a pattern before it calls `report()` of the pattern. If the match has a long run in which each character is the same as the one before it or the next digit or letter, the core skips it. One check covers one character, a sequence, and a mix of them, such as `aabbcc…` or `000123…`. So the check runs only for the few values that a pattern matched, and a rule has no code for it.

The run has to be 16 characters or more, without counting hyphens. In a random value of decimal digits, which has the fewest kinds of characters among the formats, about two of the ten digits continue a run, so the chance that a character starts such a run is about 1 in 5 to the power of 15.
After `9` or `z` the run continues with `0`, `1`, or `a`, after `0` with `a`, and after `f` with `0` or `1`, because people write `1234567890abcdef1234…` or `0123456789abcdef0123…` to fill the length. A descending sequence is not covered, because it is rare in documentation and tests.
The run also has to be a quarter of the value or more. A quarter covers a URL whose last part is the secret, such as a webhook URL, and leaves out a private key that has a run of zeros in its structure.
A pattern can put the secret in the named group `secret`, as in `dp\.st\.(?:[a-z0-9_-]{2,35}\.)?(?<secret>[A-Za-z0-9]{40,44})`. Then the core checks this group instead of the whole match. It is for a match that has a name or an ID, or the name of the variable, before the secret. A rule states only where the secret is, and the core decides whether it is a dummy value. The message and its range do not change.
A value that has `://` and an `@` before the path is a URL with credentials, and the check leaves it out.

It applies to the rules that declare `patterns` and whose `meta.id` starts with `@secretlint/secretlint-rule-`, except the pattern rule. A rule with `create()` has no match for the core to check: it reports any range, such as the whole file of the no-dotenv rule. The scope `@secretlint` on npm belongs to Secretlint, so the ID of a custom rule of another author does not start with it.
A custom rule is left out because its author did not choose this, and its tests can have such values.

### Patterns that an option turns on or off

A pattern has the optional property `when`, the condition for the pattern to be a part of the lint.
`when: "options.name"` is true when the option `name` of the rule is `true`, and `when: "!options.name"` is true unless the option is `true`.
The prefix `options.` says that the value is an option of the rule, as a rule reads `context.options`. A condition on another value, such as the shared options, can be added later with another prefix.
For example, the AWS rule has `when: "options.enableIDScanRule"` on its patterns of the access key ID and the account ID. The keywords of the account ID are common words such as `account`, so running the pattern only to discard its matches in `report()` took a large part of the lint of a repository that has the word in many files.

When `@secretlint/core` makes the lint plan of a configuration, it reads the options of each rule and leaves out the patterns whose `when` is false:

- A pattern without `when` is in the plan.
- `when` must match `!` (optional), `options.`, and a name of letters, digits, `_`, and `$` that does not start with a digit. For any other value, making the plan throws an error with the rule id and the value. So a string that a newer core supports, such as `options.a && options.b` or a reference with another prefix, is never read in another way.
- The value of the option is read from the own property of the options of that name. A property that the options object inherits, such as `constructor`, is not an option. An option that is not set is `false`.
- If the value is set and is not a boolean, making the plan throws an error with the rule id and the name of the option. The core does not convert a value to a boolean.

The plan is made once for a configuration, so the option is read once, not for each file.
A pattern that is not in the plan has no entry in the keyword matcher, so its keywords do not make the core read a file as a string, and its regular expression never runs.
`report()` of a pattern does not check the option again.

The type of the property is `SecretLintRulePatternWhen<Options>` of `@secretlint/types`: the names of the properties of `Options` whose value is a boolean (`SecretLintRulePatternBooleanOptionName<Options>`), after `options.`, with or without `!` before it, as a template literal type (`` `options.${Name}` | `!options.${Name}` ``). A name of another option, or a name that is not an option, is a type error. If `Options` has no property, such as the default `{}` and `unknown`, any name is accepted after `options.`.
The strings are the second type parameter of `SecretLintRulePattern`, `SecretLintRulePatternCreator`, and `SecretLintRuleCreator`, and its default is computed from `Options`, so a rule does not pass it. If the type of the property used `Options` directly, a rule creator with its own `Options` would not be assignable to `SecretLintRuleCreator<unknown>`, because TypeScript does not accept a type that uses the names of the properties of `Options` in place of the one of `unknown`. As a type parameter of its own, the strings of a rule are assignable to the strings of `SecretLintRuleCreator<unknown>`, which accept any name. So a list of rules with different options, such as `rules` of a preset creator and `builtinRules`, stays `SecretLintRuleCreator<unknown>[]`.

`when` is one of the properties of a pattern that the core knows, and the core throws on an unknown property. The runner `@secretlint/core/testing` keeps `when` when it removes the keywords and the scope for its comparison, because the property decides what the rule reports and is not an optimization.

### Options that allow a whole file

A rule with `create()` can report a whole file, so there is no reported value to compare with an option. Such a rule has an option for each thing that it compares, named `allow` and what is compared. The rule compares it by itself, before it calls `context.report()`.
The GCP rule has two of them, next to its existing `allows`:

```ts
export type Options = {
    /** @deprecated Use `allowPrivateKeyIds` or `allowFileNames` */
    allows?: string[];
    /** Compared with `private_key_id` of a JSON key */
    allowPrivateKeyIds?: string[];
    /** Compared with the file name of a `.p12` key */
    allowFileNames?: string[];
};
```

A file goes through these steps:

1. `create()` reads each item of the two new options. An item in the form `/source/flags`, as `@textlint/regexp-string-matcher` defines it, becomes a regular expression with `createRegExp()` of that package. Any other item is kept as a string and compared with `===`. When an option is not an array of strings, an item is empty, or `createRegExp()` throws, `create()` throws an error with the rule id and the name of the option.
2. For a JSON file, the rule parses the content and checks that it is a service account key, as before. It does not report the key when `private_key_id` is a string and matches `allowPrivateKeyIds`, or when `allows` allows the key as before.
3. For a `.p12` file, the rule does not report the key when the file name matches `allowFileNames` or `allows`. This is checked before the MAC of the file, so an allowed file costs no calculation.

The options are read in `create()`, outside the `try` around `JSON.parse()`. That `try` ignores every error, because a file that is not JSON is not a key. If an invalid option threw inside it, the key would not be reported.
The code that compares `allows` does not change.

A user of `allows` moves a regular expression, a whole ID, or a whole file name to the new option as it is. A string for a part of the value is written in full or as a regular expression, and a string for `private_key` is replaced with the `private_key_id` of the key. If a user moves such a string without changing it, the key is reported, so the mistake is seen.
The documentation of the rule, `docs/rules/gcp.md`, describes the two options, shows an example of each, and marks `allows` as deprecated.

### User-defined patterns

`@secretlint/core` reads the options of `@secretlint/secretlint-rule-pattern` as patterns of the lint plan, in the same way as the `patterns` of the other built-in rules.
The creator of the rule has `patterns: []` and no `create()`. When the core makes the plan, it finds the rule by the creator object, not by the id, and compiles each entry of `options.patterns` with `compileUserPatterns()` of `src/builtin/rules/pattern/user-patterns.ts`:

- Each RegExp-like string of `patterns` (or `pattern`) becomes a plan pattern. The string becomes a RegExp with `createRegExp()` of `@textlint/regexp-string-matcher`, which `matchPatterns()` used before, so a pattern matches the same text: `/source/flags` becomes `new RegExp(source, flags + "ug")`, and another string is escaped.
- The keywords of a plan pattern are `keywords` of the entry when it has them. Otherwise they are the result of `extractKeywords(regex)` of `src/helper/extract-keywords.ts`, or none. `keywords: []` means none: the pattern runs on every file, which is a way out when a found keyword is wrong.
- The scope is `line` when the keywords come from `extractKeywords()` and `matchesInLine(regex)` of `src/helper/matches-in-line.ts` is true. Then only the lines with a keyword are checked, also on worker threads. `matchesInLine()` reads the regular expression and is true only if no part of it can match a line feed and it has no `^` or `$` for the whole content. It is false for a syntax that it does not know, because a wrong `line` would miss a match. In every other case the scope is `file`. A keyword that the user wrote can be on another line than the match, so its scope is `file`.
- `report()` of a plan pattern checks the global `allows` and the `allows` of the entry, and reports the message `PATTERN` with the name of the entry, as the rule does today.
- `filePathGlobs` becomes a condition on the file path of a plan pattern. The core checks it before it runs the pattern, and a pattern whose glob does not match does not run, even when its keywords are found. A path is matched by `picomatch` in the same way as today.
- An entry with only `filePathGlobs` becomes a path pattern: when the path matches, it reports the file name with the range of the whole content. A path pattern does not need keywords, and the plan keeps the path patterns apart, so a file that matches no keyword and no path pattern runs no rule. The keyword scan of a worker thread does not check the path, so `requiresKeyword` of the keyword scan plan is false while a path pattern is enabled, and the workers hand every file to the main thread.
- When `options.patterns` is missing or empty, the plan has no pattern of the rule. So `secretlint --init`, which writes the rule without options, adds nothing to the lint.
- The checks of the options (both `patterns` and `pattern`, an entry without `patterns`, `pattern`, and `filePathGlobs`, and an invalid `keywords`) throw when the plan is made, before any file is linted.

The plan is made once for a configuration, so each string is parsed and each keyword is found once, not for each file.
The profile id of a plan pattern is `@secretlint/secretlint-rule-pattern#<index> <name>`, with ` (no keywords)` after the name when the pattern runs on every file.
The snapshot runner of `@secretlint/core/testing` compares the result with the result without keywords. For this rule, it passes the same creator with `keywords: []` on each entry, because the core finds the rule by the creator object.
`@secretlint/core` now imports the creator of the rule, `picomatch`, and `@textlint/regexp-string-matcher` from its main module, which were dependencies of the package already. The browser bundle of the core and the recommended preset grows from 209.75 kB to 218.21 kB (45.16 kB to 46.77 kB with gzip).

#### Finding keywords in a pattern

`extractKeywords(regex)` returns strings that every match of `regex` must contain, or `undefined`. It reads `regex.source` from the start and keeps runs of characters that every match consumes one after another:

- A literal character or an escaped punctuation character (such as `\.` or `\/`) adds to the current run. The flag `i` lower-cases an ASCII letter, because the keyword matcher ignores the case of ASCII letters.
- A character class, `.`, `^`, `$`, `\d`, `\w`, `\s`, `\b`, an escape such as `\x41` or `\u0041`, and a back reference end the current run.
- With the flag `i`, a non-ASCII character that has another case ends the current run, because the keyword matcher does not ignore its case: `/é/i` also matches `É`. A character without a case, such as `あ`, adds to the run.
- With the flag `u`, a character is a code point, so a quantifier after `🔑` is for the whole character. A lone surrogate and U+FFFD end the current run, because a keyword can not have them.
- A character with `?`, `*`, or `{0,...}` is optional, so it is dropped and the run ends. A character with `+` or `{n,...}` (`n` >= 1) is kept, and the run ends.
- A group that every match passes (no quantifier, or a quantifier with a minimum of 1 or more) gives the union of the best run of each alternative, when every alternative has one. A positive lookahead and lookbehind count as groups, because their text must be in the content. A negative lookaround ends the run.
- `|` at the top level makes the result the union of the best run of each alternative, and `undefined` when one alternative has none.
- Any syntax that it does not know, such as the flag `v` or a group with modifiers, gives `undefined`.

A run shorter than 3 bytes in UTF-8 is not used, because a short keyword is found in most files and makes the scan report many positions.
The length is in bytes, because a character that is not ASCII is less common in most files than one ASCII character: `鍵` alone is 3 bytes, and it is used.
Of the runs, the one whose shortest keyword is the longest in bytes is used.

A prototype was checked against the 38 patterns of the built-in rules: it found keywords for all of them, 24 were the same as the keywords that the rules declare, and the others were shorter (for example `http` for `http://`). On the 142 inputs of the snapshot tests, no match was in a file without one of the found keywords. 12,852 random patterns with random texts had no such match either. These checks do not prove it, so the extraction is conservative and is tested with the built-in rules.

### Keywords with a guard

An item of `keywords` of a pattern is a string or a keyword object `{ keyword, after }`, which is a guarded keyword.

```ts
{
    pattern: /(?<![A-Za-z0-9_-])00[A-Za-z0-9_-]{40}(?![A-Za-z0-9_-])/g,
    keywords: [{ keyword: "00", after: "[A-Za-z0-9_-]{40,}" }],
    scope: "line",
    report(match, context) { /* ... */ },
}
```

`keyword` is a keyword, with the same rules as an item that is a string: it can have any character, no character has a special meaning, and it is matched without the case of ASCII letters.
`after` is the guard. It has two parts, in this order:

| Part  | Syntax                                                                                                                                  | Example                     |
| ----- | --------------------------------------------------------------------------------------------------------------------------------------- | --------------------------- |
| Set   | `[` and `]` around ASCII characters and ranges such as `a-z`. `\` is written before `\` and `]`. A `-` as a character is the last item. | `[A-Za-z0-9_-]`, `[0-9a-f]` |
| Count | `{n,}`. `n` is from 1 to 255.                                                                                                           | `{40,}`, `{20,}`            |

The guard is met where at least `n` characters of the set follow the keyword.
`after` is a subset of the syntax of regular expressions, and it means what it says there: `[A-Za-z0-9_-]{40,}` is 40 or more characters of the set. A set and a least count is also all that the scan can check without going back.

The count has no `{n}` and no `{n,m}`. The guard checks only that `n` characters follow, and it does not check where the run ends: the key of the example has 40 characters, and the guard is also met in a run of 50.
So `{40}` in a guard would read as "40 characters" and mean "40 or more", and `{40,60}` would have a number that is not used. The maintainer decided that a guard must not read differently from what it checks, so the syntax has only the form that says "or more".
A rule author who copies `[A-Za-z0-9_-]{40}` from `pattern` adds the `,`, and the error for `{40}` says so.

The syntax is strict, by the decision of the maintainer: one guard has one way to write it, apart from the order of the items of the set.
So there is no `+` for `{1,}`, no `\w` and `\d` for the ranges, and no set without `[` and `]`. In the set, `\` is only before `\` and `]`, and a `-` that is a character of the set is the last item, as in `[A-Za-z0-9_-]`.
Fewer forms keep the parser small, make two guards easy to compare, and leave every other form free for a later meaning.

The pattern of the example is the reason for the guard. Its keyword `00` is in most files, so with `keywords: ["00"]` the lines of all these places are tested with the regular expression. With the guarded keyword, the scan drops these places by itself.

The guard is in `keywords`, and not in a property of its own, because it is a part of what a keyword is: where to look for the secret. One list also keeps the keywords of a pattern in one place.
It is an object, and not a new syntax in the string, because the meaning of a string of `keywords` must not change. A keyword such as `mongodb+srv://` of the database connection string rule has `+`, and it is a keyword as written.

`@secretlint/core` reads the items when it makes the lint plan, and reads `after` with a small parser of its own (`src/helper/keyword-guard.ts`). The parser has no dependency, because the core also runs in browsers.

- The parser returns the characters of the set and `n`. The characters are sorted, so `[a-z0-9]{32,}` and `[0-9a-z]{32,}` are the same guard, and two patterns that declare them for the same keyword share one entry of the keyword matcher.
- For an object that is not a guarded keyword, making the plan throws an error with the rule id and the item: `keyword` or `after` is not a string, the object has another property, `keyword` is empty or has U+FFFD or a lone surrogate, `after` has a character that is not ASCII, the set starts with `^`, the count is `{n}`, `{n,m}`, `+`, `*`, `?`, 0, or over 255, the set has `\w` or `\d`, the set has a character twice, a range is not in order, or `after` has anything else. The error for a form that has a supported form with the same meaning, such as `{40}`, `+`, and `\d`, gives that form. So a guard that a newer core supports is never read in another way, and a condition such as what is before the keyword can be added later as a property with a new name.
- A keyword is lower-cased and matched without the case of ASCII letters, as a string and as `keyword` of an object. The keyword matcher has no case-sensitive keyword any more. gitleaks, Betterleaks, and TruffleHog also lower-case their keywords and the content, and have no option for it ([gitleaks detect.go](https://raw.githubusercontent.com/gitleaks/gitleaks/master/detect/detect.go), [TruffleHog ahocorasickcore.go](https://raw.githubusercontent.com/trufflesecurity/trufflehog/main/pkg/engine/ahocorasick/ahocorasickcore.go)).
- The parser returns the set as written, and the scan compares the content with it as it is: `[a-f0-9]` is not met by `A`. A rule whose regular expression has the `i` flag writes both cases in the set, as `[A-Fa-f0-9]`. A set that is too narrow fails the tests when a test case has such a key.
- The least length of a keyword is counted in UTF-8 bytes, and it is checked when the plan is made. For an ASCII keyword, it is also the number of the characters. The keywords that the core takes out of a regular expression have the same least length. The check of guards in `@secretlint/core/testing` runs a pattern without its guards, so it alone can use a shorter keyword.
- The type of a keyword also rejects a short one, so a rule in TypeScript with `keywords: ["SK"]` does not compile. A type can not count bytes. It accepts 3 or more characters, and 1 or 2 characters without a case, such as `秘密`. The check at run time stays, because the type accepts a short keyword of digits and symbols, and a rule can be written in JavaScript. The type rejects one or two letters with a case that are 3 or more bytes, such as the Kelvin sign alone, although they work at run time. It also rejects a value whose type is only `string`.
- `after` is required. `{ keyword: "SG." }` is an error, because it would be a second way to write `"SG."`.
- The property `caseSensitiveKeywords` of a pattern is removed, by the decision of the maintainer, and nothing replaces it. It stated the case for all keywords of a pattern, and its only use was to keep a pattern from running for a common word in another case: `SG.` of the SendGrid rule, and the prefixes `AKIA` and others and `ACCOUNT` of the AWS rule. Declarative patterns have not been released, so no released rule has the property, and a core that gets the property throws on it as on any unknown property. The results of the rules do not change, because a keyword only selects where the regular expression runs. What can change is how many lines the regular expression is tested on:
    - The prefixes of the AWS access key ID become guarded keywords, such as `{ keyword: "AKIA", after: "[A-Z0-9]{16,}" }`. The set is checked as written, so `asia-northeast1` does not meet it.
    - The AWS account ID declared `ACCOUNT`, `account`, and `Account`. It declares `account` once, and almost nothing changes.
    - `SG.` of the SendGrid rule is also found in `msg.`, and its regular expression has `\w{1,128}` after `SG.`, so no guard can drop these places. The rule runs on more lines until its regular expression states the lengths of the parts of the key. That changes what the rule reports, so it is not a part of this design.
- A pattern is selected for a source if one of its keywords is found, and for a guarded keyword only where its guard is met. `scope: "line"` needs valid keywords, and a guarded keyword is one.
- `when` works as before: a pattern that is not in the plan has no entry in the matcher.

The type of an item is `SecretLintRulePatternKeyword` of `@secretlint/types`: `string | { keyword: string; after: string }`, and `keywords` of a pattern is a list of it. `meta.keywords` stays a list of strings.
Code that reads `keywords` of a pattern as strings has to handle an object. In the Secretlint repository, this is the lint plan and the runner of the tests.

Declarative patterns have not been released, so keyword objects are a part of their first release, and no released core reads `keywords` of a pattern in another way.

How the scan checks a guard is in the Design of [Secret scanning](../secret-scanning/requirements.md). How the tests check it is in the Design of [Custom rules](../custom-rules/requirements.md).

No built-in rule declares a guarded keyword at first. The keywords of the built-in rules are long, and a guard changed nothing for them in the measurement. The first use is a rule for a key with a short prefix.

`keywords` of an entry of the options of `@secretlint/secretlint-rule-pattern` gets the same items, for the patterns that a user writes. `src/builtin/rules/pattern/user-patterns.ts` passes them to the patterns of the plan, so they are read by the same code. When an entry has no `keywords`, the keywords that `extractKeywords()` takes from the regular expression have no guard. It does not use a run shorter than 3 bytes, so a pattern with a short prefix gets a keyword only if the user writes one.

### Finding candidates for built-in rules

Candidates come from issues and pull requests, and from the rules of other scanners. The rules of other scanners are used to find candidates, not to decide: a pattern is not copied because another scanner has it.

The scanners to read are:

| Scanner | Rules | Use |
| --- | --- | --- |
| [Kingfisher](https://github.com/mongodb/kingfisher) | YAML files | Read first. It has the most fixed prefixes, and includes most rules of Betterleaks |
| [Titus](https://github.com/praetorian-inc/titus) | YAML files | Adds the rules of Nosey Parker, and older formats |
| [TruffleHog](https://github.com/trufflesecurity/trufflehog) | Go code in `pkg/detectors/` | Has many services that the others do not have. Its license is AGPL-3.0, so its code and patterns are not copied |
| [gitleaks](https://github.com/gitleaks/gitleaks) | `config/gitleaks.toml` | Used to check the length of a format, not to find candidates |

In a comparison of six scanners, the first three had nearly all fixed prefixes. [Betterleaks](https://github.com/betterleaks/betterleaks) and [Nosey Parker](https://github.com/praetorian-inc/noseyparker) had none that the others did not have, so they are not read.

1. Get the latest rules of the scanners to read, and the data of the GitHub documentation that is described in the next section.
2. Keep the patterns with a fixed prefix or another fixed string in the value. This drops the patterns that need the name of the service near the value, which are most of the detectors of TruffleHog.
3. Put the same prefix of several scanners together, and remove the prefixes that a built-in rule already detects. Compare by prefix, not by service: a service that has a rule can have other formats that the rule misses, such as `gldt-` of GitLab next to `glpat-`.
4. List all candidates that are left, also the ones of services that are not well known. How widely a service is used decides the order, so a candidate is not dropped for it.
5. Check each candidate with the steps of the next section, and write the result and the reason in the list, also for a candidate that is not added. The same candidate is then not examined again without a new reason.

This is repeated before a major release, because the rules that were added in the meantime become a part of the recommended preset there.

### Choosing a secret for a built-in rule

The conditions are in the [Requirements](requirements.md#which-secrets-a-built-in-rule-detects). They are checked in this order, so that a secret that cannot have a rule is dropped before the pattern is measured.

1. **Source of the format.** Look for the prefix and the length in the documentation of the service, then in its source code. When neither has it, look for the secret in [the data of the GitHub documentation](https://github.com/github/docs/blob/main/src/secret-scanning/data/pattern-docs/fpt/public-docs.yml): `hasPushProtection: true` means that GitHub blocks it. This data has no regular expression, so the length comes from other scanners, and the pull request says so.
2. **Whether it is a secret.** Read in the documentation what the value is for. A key for a browser or an application, such as `pk_live_`, and an identifier, such as the `SK` SID of Twilio, are dropped.
3. **Distinct format.** Write the pattern without the name of the service. When other services use the same prefix, or the pattern needs a word near the value, the secret is dropped.
4. **False positives.** Add the rule to the canary preset, and run `pnpm run compare` with the sets up to `huge`. The comparison uses the canary preset, so each new finding comes from the new rule. Read each finding: a finding that is not in the correct format of the secret is a false positive, and the pattern is made narrower or the rule is not added.
5. **Speed.** Read the run time and the pattern work in the same comparison. When the keyword is short or common, add a guard, and compare again.

The pull request of the rule has the source of the format and the result of the comparison.

The review for about every ten rules uses `--profile` and the same comparison. It looks at the costs that grow with the number of rules, such as the creation of the regular expressions at startup and keywords that share a prefix.

### The built-in table and the presets

`@secretlint/core/builtin` exports the lists `builtinRules`, `recommendedRules`, and `canaryRules`, the presets `presetRecommend` and `presetCanary`, and `getBuiltinRule(id)`, which returns the rule or preset for a full rule id, or `undefined`.

`@secretlint/core/builtin/recommend` exports the part for the recommended preset: `recommendedRules`, `presetRecommend`, and `getRecommendedRule(id)`. It imports only the files of the recommended rules. Each rule is a file, and the time to load the files grows with the number of rules, so a run with the recommended preset does not load the other rules.
`@secretlint/core/builtin` imports this module and exports the same objects, so a creator is the same object from both modules.

Both presets are made by one `createPreset(id, rules)`. A preset has `meta.type: "preset"`, its list of rules as `rules`, and a `create()` that calls `context.registerRule()` for each rule in order.
`@secretlint/core` matches each registered rule with the `rules` entries of the preset entry by rule id, and applies its `options`, `severity`, and `allowMessageIds`.
A rule whose entry has `disabled: true` is not registered, in the same way as a top-level entry with `disabled: true`.

`canaryRules` is the source of the rule list. A new rule is added to `canaryRules` first, and to `recommendedRules` in a major release.
Currently `canaryRules` is a copy of `recommendedRules`.
A rule that is not planned for the recommended preset is added to `builtinRules` only. `getBuiltinRule` resolves its id in the same way, so the configuration loader needs no change for it.

### Packages of the same names

The directories `packages/@secretlint/secretlint-rule-<name>` of the built-in rules and of the two presets are deleted. Their READMEs move to `docs/rules/`, and the rest of each directory, which only re-exported `@secretlint/core`, is not kept.
The packages in the repository that depend on them stop depending on them:

- `secretlint` depends on `@secretlint/secretlint-rule-preset-recommend`. It does not need it, because the configuration loader finds the preset in `@secretlint/core`.
- `--init` (`@secretlint/config-creator`) writes the recommended preset first, followed by the rule packages that it finds in `package.json`. It writes the preset even when `package.json` does not have the preset package, so that a new user does not need the preset package. When `package.json` has the canary preset package, it writes the canary preset instead of the recommended preset. It does not write the presets again, nor a rule package of a rule that the preset has, because a rule registered twice makes the lint fail.
- The Docker image, the binary, the examples, and the browser test name the preset package in their `package.json` or configuration, and stop naming it as a package.

The released versions of the rules point `docs.url` to the READMEs of these directories (`blob/master/packages/%40secretlint/secretlint-rule-<name>/README.md`). These links of the older versions break when the directories are deleted. This is accepted, because the link is only a link of a message.

### Documentation of the rules

The page of each built-in rule and preset is `docs/rules/<name>.md`. It has the description, the usage, the message IDs, and the options of the rule. It has no installation steps, and no sections of a package, such as the change log, the author, and the license.
The page is in `docs/`, with the other documents for users, and not next to the code of the rule. So moving the code, as the move into `@secretlint/core` did, does not move the page, and the URL in the released packages stays valid.

`docs.url` uses `blob/HEAD`. GitHub resolves `HEAD` to the default branch, so the URL does not depend on the name of the branch. A URL with a branch name, such as `master` or `main`, depends on the name; with `HEAD`, a rename of the branch does not matter.
`@secretlint/core` adds `#<message ID>` to `docs.url`, as before.

### Check of the links

`scripts/check-links.mts` checks the links to the files of the repository. It is TypeScript that Node.js runs by stripping the types, and it uses only the modules of Node.js, so it needs no install and no build. `pnpm run check-links` runs it, and the job `links` of the workflow `test` runs it on each pull request.

1. It lists the files with `git ls-files`, and keeps the text files (`.md`, `.ts`, `.mts`, `.cts`, `.js`, `.mjs`, `.cjs`, `.json`, `.yml`, `.yaml`) that are not excluded: `CHANGELOG.md`, `snapshots/` and `test/fixtures/`, `archieves/`, `node_modules/`, and `examples/benchmark/targets/`.
2. In each file, it finds the URLs `github.com/secretlint/secretlint/{blob,tree,raw}/{master,HEAD}/<path>` and `raw.githubusercontent.com/secretlint/secretlint/{master,HEAD}/<path>`, decodes `<path>`, and checks that the path exists in the working tree.
3. In each Markdown file, it removes the code blocks and the inline code, finds the links `[text](path)` that are not URLs or anchors, and checks that the path exists relative to the file, or to the root when the path starts with `/`.
4. It skips a path with a placeholder of a template (`{{` or `<`), and the part after `#` or `?`.
5. It prints each link that points to a missing path, as `file:line: link -> path`, and exits with 1.

The check reads the working tree, so a pull request that deletes a file and a link to it in the same commit passes, and a pull request that deletes only the file fails.

### Tests

The snapshot test cases are in `packages/@secretlint/core/test/builtin/rules/<name>/snapshots/`.
They run with the runner `@secretlint/core/testing`, which checks each case in the same way as `@secretlint/tester`: the results of the bytes source, the string source, and the rule without its keywords optimization must be the same.
The runner is in `@secretlint/core` because `@secretlint/tester` depends on `@secretlint/core`, so the tests of `@secretlint/core` cannot use `@secretlint/tester` without a cycle in the workspace.
`@secretlint/tester` wraps the runner, and adds the loading of the configuration file through the configuration loader.

In the tests of `@secretlint/core`, the configuration files of the test cases name rule ids, and the runner looks them up with `getBuiltinRule`.
A test fails when a rule directory has no snapshot directory.
The presets have no test cases of their own. Their test runs each test case of each rule in the preset through the preset, with the options of the rule under the preset entry, and checks two things: the messages of the rule are the same as the `output.json` of the rule, with `ruleParentId` of the preset, and an `ok.*` case has no message of any rule in the preset. The second check finds a rule of the preset that reports a value that another rule treats as valid.
Before, the test cases of the rules were copied into a snapshot directory of each preset by a script. The copies had the same content except `ruleParentId`, and had to be copied again when a rule changed, so the test reads the cases of the rules instead.

`pnpm run gen:rule` creates the rule directory and the test cases `ng.secret` and `ok.valid` in `@secretlint/core`, and the page `docs/rules/<name>.md`.

## Architecture and sequence diagrams

No diagram is needed: a preset is a list of rules, and its only interaction is `registerRule()` during the setup of a lint.

## Data model and ER diagrams

- **Rule creator:** `meta` (id, type, recommended, supportedContentTypes, docs.url, optional keywords), `messages`, and either `patterns` or `create()`.
- **Pattern:** `pattern`, optional `keywords` (strings, or keyword objects `{ keyword, after }`), `scope`, and `when`, and `report()`.
- **Preset creator:** `meta` (id, type `preset`), `rules` (rule creators), and `create(context, options)`.
- **Preset entry of the configuration:** `id`, `options`, and `rules`, a list of entries with `id`, `options`, `severity`, `allowMessageIds`, and `disabled`.

## APIs and interfaces

- `@secretlint/core/builtin`: `builtinRules`, `recommendedRules`, `canaryRules`, `presetRecommend`, `presetCanary`, `getBuiltinRule(id)`, and `builtinRuleIds`.
- `@secretlint/core/builtin/recommend`: `recommendedRules`, `presetRecommend`, and `getRecommendedRule(id)`, without loading the other built-in rules.
- `@secretlint/core/builtin/rules/<name>`: `creator` and `messages` of one rule.
- `@secretlint/core/testing`: `createSnapshotTestCases(options)`, which returns the test cases of a snapshot directory.
- `docs.url` of a rule: `https://github.com/secretlint/secretlint/blob/HEAD/docs/rules/<name>.md`.
- `pnpm run check-links` (`node scripts/check-links.mts`): exits with 0 when every checked link points to an existing file, and with 1 otherwise.

## External service integration

`@secretlint/core` is published to the npm registry from the release workflow of the repository. The packages of the same names are no longer in the workspace, so the workflow does not publish them.

## Data handling

Rules receive the content of one file from `@secretlint/core` and return messages. They do not store or send content.

## Authentication and authorization notes

None. Rules run with the permissions of the process that runs Secretlint.

## Security considerations

A regular expression of a rule limits its repetition so that a crafted file does not make the scan take too long.

## Deployment notes

The packages of the same names are removed in the next major release, which is a breaking change for code that imports from them. A configuration or a `package.json` that names them keeps working, because the built-in rules are used.
After the release, the maintainer deprecates the packages on npm (`npm deprecate`) with a message that the rule is built into Secretlint and the package can be removed. Deprecation can not be done before the release, because the last published versions are still the ones that users install.
When the default branch is renamed, the triggers of the workflows that name `master` change in the same pull request.
Because `--init` writes the recommended preset without the preset package, the documentation tells users to install only `secretlint`.

## Alternatives considered

- **A check of dummy values in each rule:** Each rule would call a helper in its `report()`. It was not chosen: the check is the same for every rule, and a new rule could miss it.
- **A property that turns the check off for a pattern:** It would keep the token whose name has a sequence, but the pattern would report every dummy value again. The group `secret` keeps the check.
- **Entropy of the value:** The core could drop a value whose characters have a low entropy. It was not chosen: a limit that drops a word is near the entropy of a short real value, and a user can not see from a value why it is not reported.
- **One package per rule, with the rules bundled into the presets:** This was the design before the change. Each new rule needed a new npm package, and publishing it took the manual steps of trusted publishing described above.
- **One separate package for the built-in rules:** The rules and their tests would be in a package next to `@secretlint/core`, as Biome keeps its rules in a crate separate from its engine. It was not chosen, because the rules and the engine must have the same version. `@secretlint/core` runs the `patterns` that the rules declare, and a new rule on an older engine is not supported, so a separate package could be installed in a version that does not match `@secretlint/core`. With one package, the rules always come with the engine that runs them, and only one package has to be published and installed. The rules, the engine, and the tests are in one package, as oxlint and ESLint do.
- **One option `allows` for the GCP rule, as before:** One string is compared with the ID, the private key, or the file name, depending on the file. It was not chosen by the maintainer: the name does not say what is compared.
- **Only `allowFileNames` for both kinds of keys:** One option would be enough. It was not chosen, because the file name stays the same when the content is replaced with a new key, and the new key would not be reported.
- **`allowPrivateKeys` for `private_key`:** It would keep every use of `allows`. It was not chosen by the maintainer: the user would write a private key in the configuration file, and `private_key_id` names the same key.
- **RegExp-like strings as in `allows`:** Every string of `allows` could be moved as it is. It was not chosen by the maintainer: a string would match a part of the value, so `key.p12` would also allow `my-key.p12`.
- **Only exact strings:** `allowFileNames` of `@secretlint/secretlint-rule-no-dotenv` is compared in this way. It was not chosen by the maintainer, because several files, such as `test-a.p12` and `test-b.p12`, could not be allowed with one item. A string that is not a regular expression works in the same way in both rules.
- **A warning when `allows` of the GCP rule is set:** The user would notice the deprecation without reading the documentation. It was not chosen, because the option keeps working, and a warning would appear in every run of a correct configuration.
- **A function `enabled(options)` on a pattern:** The pattern would have a function that returns whether it is enabled. It can express any condition, but it was not chosen. A rule states what it finds as data and `@secretlint/core` runs it, and a function hides from the core which option it reads. Each rule would also write its own condition, so the same value of an option, such as the string `"true"`, could enable a pattern in one rule and not in another. With `when`, the condition is in one place in the core, the name is checked by the type, and the data can be listed or passed to another thread.
- **Two properties, `enabledByOption` and `disabledByOption`:** Each would have the name of an option. It was not chosen, because a pair of properties for one condition grows with each new kind of condition, and a pattern could have both. One condition with `!` writes both, as the `when` clause of VS Code and CEL do.
- **The name of the option without `options.`:** `when: "enableIDScanRule"` is shorter. It was not chosen, because a bare name can only mean an option of the rule. With the prefix, a condition on another value can be added later with another prefix, and the existing conditions keep their meaning.
- **An expression language such as CEL:** The condition would be any expression of the options. It was not chosen: an evaluator adds a dependency and size to `@secretlint/core`, which also runs in browsers, a free expression can not be checked by the type of the options, and the only use today is one boolean option. `when` is written so that it reads as a subset of such a language, and the core rejects what it does not support, so operators can be added later.
- **Reading a truthy value as true:** The string `"true"` enabled the patterns of the AWS rule when the rule checked the option in `report()`. It was not kept, because `when` is a new property with no behavior to keep, and a condition on a boolean should not depend on how each value converts. A configuration with such a value stops with an error instead of changing its result silently.
- **Returning early in `report()` when the option is not set:** This was the design before the change. The result is the same, but the keywords of the pattern were searched, the file was read as a string, and the pattern ran on it, only to discard every match.
- **Finding the pattern rule by its id:** The core would skip `@secretlint/secretlint-rule-pattern` without patterns by its id. It was tried (#1825) and not chosen: it adds an exception for one rule to the plan and to the cache of the plan, a rule of another package with the same id would be skipped, and a rule without keywords still runs on every file when it has patterns.
- **Patterns from a function of the rule:** The rule would return its patterns from a function of the options. It was not chosen, because a rule states what it finds as data and the core runs it. The pattern rule is the only rule whose patterns come from the configuration, so the core owns this one conversion.
- **A new property of the configuration file for user-defined patterns:** Patterns could be written at the top level of the configuration file instead of the options of a rule. It was not chosen now, because existing configurations name the rule, and the messages have its rule id. It can be added later on top of the same conversion.
- **Only the keywords that the user writes:** The core would not find keywords in a pattern. It was not chosen, because the existing configurations have no `keywords`, and they would still run on every file.
- **Keywords for the non-ASCII letters that fold to an ASCII letter:** With the flag `i`, the core could add the Kelvin sign and the long s to the keywords that have `k` or `s`. It was not chosen: the Kelvin sign and `k` are different characters, the number of keywords would grow with each `k` and `s`, and Secretlint prefers no false positive to no false negative. A user who wants to find them writes such a keyword.
- **Ignoring the case of all letters in keywords:** `é` would find `É`. It was not chosen: the length of a character in UTF-8 can change with its case, one character can have more than one counterpart, such as `k`, `K`, and the Kelvin sign, and it depends on the version of Unicode. A rule that needs both cases writes both keywords.

- **A guard that the core takes from the regular expression of the pattern:** The rule would declare only keywords, and the core would read what follows the keyword from `pattern`. Betterleaks infers its guard from the regular expression in this way ([assignment_guard.go](https://raw.githubusercontent.com/betterleaks/betterleaks/main/scan/assignment_guard.go)). A prototype did this for the measurement. It was not chosen by the maintainer: whether a guard is found depends on how the regular expression is written, such as a lookbehind before the keyword or a group after it, and the prototype found no guard for 21 keywords of the built-in rules for this reason. The rule author also can not see which guard is used. A guard that the rule states is data that can be read, tested, and shown in the profile.
- **A new syntax in the strings of `keywords`:** A string of `keywords` with a set and a count, such as `00[A-Za-z0-9_-]{40}`, would be read as a guarded keyword. It was not chosen, because it changes the meaning of an existing property: a keyword such as `mongodb+srv://` or `[default]` is a valid keyword today, and it would need an escape.
- **A property of its own, `guardedKeywords`, with one string for the keyword and the guard:** This was the first proposal. It was not chosen by the maintainer: a guard is an extension of a keyword, so it is in `keywords`. One string would also need `\` before the characters of the keyword that have a meaning in a regular expression, such as `pk\.`, while `keyword` of the object is written as it is.
- **An object without a syntax, such as `{ keyword: "00", chars: "A-Za-z0-9_-", min: 40 }`:** It needs no parser for the count. It was not chosen, because the set still needs a syntax for ranges, and it can not be copied from the regular expression.
- **A keyword that is not a part of the secret:** The pattern would use the name of the service as its keyword, and report the value near it. It was not chosen by the maintainer: Secretlint does not add a rule that reports a value because of a word near it. A rule finds a secret by the format of the secret.
- **Short forms such as `+`, `\w`, and `\d`:** They are common in regular expressions, and the first proposal had them. They were not chosen by the maintainer: each is a second way to write a guard that the syntax can already state.
- **A count with a most that is not used:** `{n}` and `{n,m}` would be accepted and mean `{n,}`, so that the start of `pattern` can be copied as it is. A regular expression that is tested at one place also matches the start of a longer run. It was not chosen by the maintainer: `{40}` reads as "40 characters", and the guard would mean something else than it reads.
- **More syntax: a most of the count that is checked, what follows the run, what is before the keyword, and a set with `^`:** A regular expression can state these, and they can drop more places. They were not added. A most and an end are true only if the regular expression of the pattern also states an end, so they are easy to write wrong. A set with `^` has characters that are not ASCII, and then the bytes and the string count differently. The core rejects all of them now, so each can be added later without changing the meaning of an existing string.
- **A case-sensitive keyword:** An option would say if a keyword is case-sensitive, as `caseSensitive` of the keyword object or `caseSensitiveKeywords` of the pattern, or a keyword object would always be matched as written. Earlier versions of this design had each of them. They were not chosen by the maintainer: a rule that always matches without the case is simpler to write, and the cost is only that the regular expression can be tested on more lines. A guard, which is checked as written, takes that cost away where the secret has a fixed case.
- **Keywords that follow the `i` flag of the regular expression:** A keyword would be case-sensitive when the regular expression of its pattern has no `i` flag. It was not chosen: no other tool that was looked at does this, and a missing `i` flag is often not a decision of the rule author.

- **Keep the packages as thin packages that re-export the built-in rules:** Code that imports from them keeps working. It was not chosen by the maintainer: two places for the same rule are confusing, the effect of the removal is small because a configuration does not need the packages, and each package costs a publish in every release.
- **A URL with the version, such as `blob/v14.0.0/...`:** A tag does not move, so the URL never breaks, even when the file is deleted later. It was not chosen: the user reads the page of an old version, and a fix of the page does not reach it; the version has to be put into the code of the rule at build time; and the URL of a version that is not released yet does not open.
- **A site for the documentation on GitHub Pages:** The URL would not depend on the files of the repository, as `eslint.org/docs/latest/rules/<name>` does for ESLint. It was not chosen now: a site needs a build and its own maintenance, and GitHub Pages of this repository already publishes the benchmark results from the branch `gh-pages`. A site can be added later; the pages in `docs/rules/` then link to it.
- **The README next to the code, in `core/src/builtin/rules/<name>/README.md`:** The code and the page of a rule would be in one directory, as the packages had them. It was not chosen by the maintainer: users look for documents in `docs/`, and a page next to the code moves when the code moves.
- **A URL with `main`:** `blob/main/...` names the branch that the maintainer wants. It was not chosen, because it does not open before the rename, and it would break again with another rename. `HEAD` opens before and after.
- **A link checker that uses the network, such as lychee:** It also checks links to other sites. It was not chosen, because its result depends on the network and on other sites, so a pull request can fail for a reason outside it. The links that break when a file moves are the links into this repository, and they can be checked from the working tree.

## Open questions

- The open questions of the Requirements: the rename of the default branch, the documentation of the four custom rules that Secretlint publishes, and the anchors of the message IDs.
- The open questions of the Requirements: guards for `meta.keywords`, and the next rule that gets a guarded keyword.
