# Secretlint Rule

Secretlint Rule is a npm package.

## Requirements

- `export const creator: SecretLintRuleCreator = { /* rule implementation */}`
    - `creator` function should have `meta`, `messages`, and `create` function
- Package name should start with `secretlint-rule-*` or `@scope/secretlint-rule-*`

## Example: `@secretlint/secretlint-rule-example`

[@secretlint/secretlint-rule-example](../packages/@secretlint/secretlint-rule-example) is an example package. 

This secretllint rule just do following:

- Found `"secret"` word and report it

Implementation:

- A rule should export `creator` object
  - `messages`: MessageIds
  - `meta`: meta information for the rule
    - `id`: `id` should be equal to `package.json`'s `name`
    - `recommended`(optional): recommended to use
    - `type`: `"scanner"`
    - `supportedContentTypes`: "text" or "binary" or "all"
      - If specified `["text"]`, secretlint pass the content of text to the rule.
      - In other words, secretlint does not pass binary content
    - `docs`
      - `url`: document base url. secretlint show `{docs.url}#{MessageId}` in results.
  - `create`: main logic of the rule

`@secretlint/types` package includes type definition for secretlint rule.

```ts
import type { SecretLintRuleCreator, SecretLintSourceCode } from "@secretlint/types";

// MessageIds
export const messages = {
    EXAMPLE_MESSAGE: {
        en: (props: { ID: string }) => `found secret: ${props.ID}`,
        ja: (props: { ID: string }) => `secret: ${props.ID} がみつかりました`
    }
};

// export named `creator`
export const creator: SecretLintRuleCreator = {
    // required `messages` property
    messages,
    // meta object for rule
    meta: {
        // rule.meta.id should be same with package.json name
        id: "@secretlint/secretlint-rule-example",
        recommended: false,
        // type
        type: "scanner",
        // support content types: "text" or "binary" or "all"
        supportedContentTypes: ["text"],
        // Documentation Base URL for the package
        docs: {
            url:
                "https://github.com/secretlint/secretlint/blob/master/packages/%40secretlint/secretlint-rule-example/README.md"
        }
    },
    // Rule Logic
    create(context) {
        // Create Translate instance
        const t = context.createTranslator(messages);
        return {
            // source has `content`, `filePath` etc...
            file(source: SecretLintSourceCode) {
                const pattern = /secret/gi;
                const matches = source.content.matchAll(pattern);
                for (const match of matches) {
                    const index = match.index || 0;
                    const matchString = match[0] || "";
                    const range = [index, index + matchString.length];
                    // Report found "secret"
                    context.report({
                        // Replace "found secret: {{ID}}" with `ID` data
                        message: t("EXAMPLE_MESSAGE", {
                            ID: matchString
                        }),
                        range
                    });
                }
            }
        };
    }
};
```

### Test: `@secretlint/secretlint-rule-example`

Secretlint testing is based on Snapshot testing like [Jest](https://jestjs.io/docs/ja/snapshot-testing).

Secretlint provide `@secretlint/tester` for testing.
It will help you to write snapshot testing for your rule.

`@secretlint/tester` supports Node.js's [Test runner](https://nodejs.org/dist/latest-v22.x/docs/api/test.html#test-reporters) for testing as test runner.

- Requires Node.js 22.18.0+

There are a template for testing.

`test/index.test.ts`

```ts
import test from "node:test";
import { snapshot } from "@secretlint/tester";
import { creator as rule } from "../src/index.js";

test("@secretlint/secretlint-rule-basicauth", async (t) => {
    await snapshot({
        // Base Config
        // You can override by each snapshot
        defaultConfig: {
            rules: [
                {
                    id: "@secretlint/secretlint-rule-basicauth",
                    rule,
                    options: {}
                }
            ]
        },
        updateSnapshot: !!process.env.UPDATE_SNAPSHOT,
        snapshotDirectory: new URL("./snapshots", import.meta.url),
    }).forEach((name, test) => {
        return it(name, async (context) => {
            const status = await test();
            if (status === "skip") {
                context.skip();  // skip test when update snapshot
            }
        });
    });
});
```

<details>
<summary>CommonJS version</summary>

Basically, recommended to write ESM.
If you have written a rule in CommonJS, you can use dynamic import for loading `@secretlint/tester`.

```js
const test = require("node:test");
const { creator: rule } = require("../src/index.js");
test("@secretlint/secretlint-rule-example", async (t) => {
  const snapshot = (await import("@secretlint/tester")).snapshot;
  return snapshot({
    defaultConfig: {
      rules: [
        {
          id: "@secretlint/secretlint-rule-example",
          rule,
          options: {},
        },
      ],
    },
    updateSnapshot: !!process.env.UPDATE_SNAPSHOT,
    snapshotDirectory: new URL("snapshots", import.meta.url),
  }).forEach((name, test) => {
    return t.test(name, async (context) => {
      const status = await test();
      if (status === "skip") {
        context.skip();
      }
    });
  });
});
```

</details>

Creating test case

- `<snapshots_dir>/<test_case_name>/`
    - `input.*` is input file (any extension)
    - `output.json` is output file that is created by `@secretlint/tester`

```
test/
├── index.test.ts
├── snapshots
│   ├── ng.secret
│   │   ├── input.txt
│   │   └── output.json
│   └── ok.valid
│       ├── input.txt
│       └── output.json
└── tsconfig.json
```


Run Test

```sh
# for .js file
$ node --test test/index.test.js
# for .ts file
$ node --loader ts-node/esm --test test/index.test.ts
```

Update snapshots

```sh
# for .js file
$ UPDATE_SNAPSHOT=1 node --test test/index.test.js
# for .ts file
$ UPDATE_SNAPSHOT=1 node --loader ts-node/esm --test test/index.test.ts
```


For example, `test/snapshots/ng.secret/input.txt` has the following content

```
THIS IS SECRET.
```

The `output.json` for `ng.secret/input.txt` is following json.

```json
{
    "filePath": "[SNAPSHOT]/ng.secret/input.txt",
    "sourceContent": "THIS IS SECRET.",
    "sourceContentType": "text",
    "messages": [
        {
            "message": "found secret: SECRET",
            "range": [
                8,
                14
            ],
            "ruleId": "@secretlint/secretlint-rule-example",
            "loc": {
                "start": {
                    "line": 1,
                    "column": 8
                },
                "end": {
                    "line": 1,
                    "column": 14
                }
            },
            "severity": "error",
            "messageId": "EXAMPLE_MESSAGE",
            "docsUrl": "https://github.com/secretlint/secretlint/blob/master/packages/%40secretlint/secretlint-rule-example/README.md#EXAMPLE_MESSAGE",
            "data": {
                "ID": "SECRET"
            }
        }
    ]
}
```

If you ok with the output, please commit it.
If you not ok with the output, fix rule and update snapshots again.

## Publishing

If you want to publish your secretlint rule, see following documents.

### Package Naming Conventions

Secretlint rule package naming should have `secretlint-rule-` prefix.
 
- `secretlint-rule-<name>`
- `@scope/textlint-rule-<name>`
    - secretlint supports [Scoped packages](https://docs.npmjs.com/misc/scope "Scoped packages")

Example: `secretlint-rule-example`

Secretlint user use it following:

```json
{
    "rules": [
      { 
        "id": "secretlint-rule-example"
      }
    ]
}
```

Example: `@scope/secretlint-rule-example`

Secretlint user use it following:

```json
{
    "rules": [
      {
        "id": "@scope/secretlint-rule-example"
      }
    ]
}
```

### Rule Naming Conventions

The rule naming conventions for secretlint are simple:

- If your rule is disallowing something, prefix it with `no-`.
    - For example, `no-todo` disallowing `TODO:` and `no-exclamation-question-mark` for disallowing `!` and `?`.
- If your rule is enforcing the inclusion of something, use a short name without a special prefix.
    - If the rule for english, please uf `secretlint-rule-en-` prefix.
- Keep your rule names as short as possible, use abbreviations where appropriate.
- Use dashes(`-`) between words.

For more details, please see following:

- [package.json | npm Documentation](https://docs.npmjs.com/files/package.json "package.json | npm Documentation")

## Declarative patterns

If your rule finds secrets with regular expressions, you can define the rule with `patterns` instead of `create()`.
A rule needs `patterns` or `create()`. If it has `patterns`, secretlint does not call `create()`.

```ts
import type { SecretLintRuleCreator } from "@secretlint/types";

export const messages = {
    EXAMPLE_TOKEN: {
        en: (props: { TOKEN: string }) => `found example token: ${props.TOKEN}`,
    },
};
export const creator: SecretLintRuleCreator = {
    messages,
    meta: {
        id: "secretlint-rule-example",
        recommended: true,
        type: "scanner",
        supportedContentTypes: ["text"],
    },
    patterns: [
        {
            pattern: /example_[A-Za-z0-9]{32}/g,
            // every match contains one of the keywords
            keywords: ["example_"],
            // a match never includes a line break
            scope: "line",
            report(match, context) {
                const t = context.createTranslator(messages);
                context.report({
                    message: t("EXAMPLE_TOKEN", { TOKEN: match.text }),
                    range: match.range,
                });
            },
        },
    ],
};
```

Secretlint scans the content once for the keywords of all rules, and runs a pattern only where its keywords are found.
A rule with `patterns` costs almost nothing for the files that do not contain its keywords.
A rule that has only `patterns` needs secretlint that supports `patterns`. An older secretlint reports that the rule should have `create` function.
Secretlint also throws an error if a pattern has a property that it does not know, so a rule that uses a newer property never runs with a different result on an older secretlint.

If an option of the rule turns a pattern on or off, set `when` of the pattern instead of returning early in `report()`.
`when` refers to a boolean option of the rule as `options.<name>`:

- `when: "options.name"`: the pattern is enabled only when the option is `true`.
- `when: "!options.name"`: the pattern is enabled unless the option is `true`.

An option that is not set is `false`. Secretlint reads the option once for a config. A disabled pattern is not a part of the lint: its keywords are not searched, and the pattern never runs.
The type accepts only the name of an option whose value is a boolean. Secretlint throws an error if the value of the option is not a boolean, and if `when` is another string, such as an expression with another operator.

```ts
type Options = { enableIDScan?: boolean };
// ...
{
    pattern: /example_id_[0-9]{12}/g,
    keywords: ["example_id_"],
    when: "options.enableIDScan",
    report(match, context) { /* ... */ },
}
```

`@secretlint/tester` checks `keywords` and `scope` of your patterns: it fails if the result differs from running the patterns on the whole content.

A keyword can have any character, and the case is ignored only for ASCII letters. A keyword without a guard has 3 or more characters, and a character that is not ASCII counts as its UTF-8 bytes. A shorter one in a pattern is an error, in most cases already in the type of TypeScript, and in `meta.keywords` it makes the rule run on every file. If the prefix of a secret is short or common, such as `00` or `SK`, the keyword is in most files and the pattern runs for many lines.
For such a keyword, write the characters that follow it in the secret as a guard: `{ keyword, after }`. Secretlint finds the keyword only where the guard is met, while it scans for the keywords.

```ts
{
    // "00" and 40 characters
    pattern: /(?<![A-Za-z0-9_-])00[A-Za-z0-9_-]{40}(?![A-Za-z0-9_-])/g,
    keywords: [{ keyword: "00", after: "[A-Za-z0-9_-]{40,}" }],
    scope: "line",
    report(match, context) { /* ... */ },
}
```

- `after` is one set of ASCII characters and one least count, in the syntax of regular expressions: `[...]` and `{n,}`. `n` is from 1 to 255. The keyword and `n` characters are 3 or more characters together.
- In the set, write characters and ranges such as `a-z`. `\` is written only before `\` and `]`, and a `-` as a character is the last item.
- The set is compared as it is written: `[a-f0-9]` does not have `A`. So a guard also keeps a pattern from a common word in another case: `{ keyword: "ASIA", after: "[A-Z0-9]{16,}" }` is not found in `asia-northeast1`.
- The syntax is strict: a guard has one way to write it. Other forms, such as `{40}`, `{32,40}`, `+`, `\d`, and `[^...]`, are an error, and the error tells the supported form.
- A guard must be true for every secret of the pattern. `@secretlint/tester` fails with the rule, the keyword, the guard, and the position if a guard rejects a secret that the pattern reports. A guard that is too loose only makes the lint slower.
- The tests need a test case for each keyword with a guard: a secret that the rule reports, with the keyword and the characters that meet the guard. `@secretlint/tester` fails if a keyword with a guard has no such test case, because the tests can not tell if that guard is right.

## Performance

Use `--profile` option for checking performance of your rule.

```
$ secretlint --profile "**/*"
```

`--profile` prints a summary of the run. Its size does not depend on the number of files.
The first lines have the total time, the time to start before the command runs, the peak memory, and the CPU time.

- **Core time** and **Timeline**: what all cores do, and what they wait for. See [Read the performance profile](./performance-profile.md)
- **Phase**: where the time goes: loading the config, searching files, reading files, the keyword scan that all rules share, and so on
- **Rule**: the time of each rule
- **Pattern**: the time of each pattern of `patterns`, how many times it ran, and how many matches it found.
  A pattern with many `Runs` and no `Matches` may need more specific `keywords`
- **Keyword with a guard**: how many places of a keyword with a guard were found, and how many met the guard. In a large lint, the first number is an estimate
- **File**: the files that took the longest time to lint

The text output shows the top 10 of the rules, the patterns, and the files.
`--profile --format json` prints all of them as JSON. With `--profile`, the standard output has only the summary and no lint results.


## Tips

### Add Word boundary

For example, Use RegExp for finding token-like string:

```js
/(?:ACCESS|access|Access)_?(?:KEY|key|Key)[:=]([A-Za-z0-9/\+=]{12})/
```

It will work, but it has some false-positive.

Because, It will match a token string that longer than 40 characters like follows.

```js
ACCESS_KEY=ENCTRYPEDENCTRYPEDENCTRYPEDTOKEN
```

Litte patch is adding Word boundary `\b` pattern.

```js
/(?:ACCESS|access|Access)_?(?:KEY|key|Key)[:=]([A-Za-z0-9/\+=]{12})\b/
```
