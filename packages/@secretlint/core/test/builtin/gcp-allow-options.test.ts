import type { SecretLintRuleContext } from "@secretlint/types";
import { creator as rule } from "../../src/builtin/rules/gcp/index.js";
import { createAllowMatcher } from "../../src/builtin/rules/gcp/createAllowMatcher.js";

const context = { createTranslator: () => () => ({}) } as unknown as SecretLintRuleContext;

describe.each(["allowPrivateKeyIds", "allowFileNames"])("gcp: %s", (optionName) => {
    it.each([
        ["a string", "key.p12"],
        ["null", null],
        ["a list with a number", [1]],
        ["a list with an empty string", [""]],
        ["a list with an invalid regular expression", ["/(/"]],
    ])("throws an error for %s", (_, value) => {
        expect(() => rule.create(context, { [optionName]: value } as {})).toThrow(
            `@secretlint/secretlint-rule-gcp: the option "${optionName}"`,
        );
    });
});

it("gcp: a regular expression gives the same result for each file", () => {
    const isAllowed = createAllowMatcher("allowFileNames", ["/test/"]);
    expect([isAllowed("test.p12"), isAllowed("test.p12"), isAllowed("key.p12")]).toEqual([true, true, false]);
});
