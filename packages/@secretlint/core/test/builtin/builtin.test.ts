import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert";
import {
    builtinRuleIds,
    builtinRules,
    canaryRules,
    getBuiltinRule,
    presetCanary,
    presetRecommend,
    recommendedRules,
} from "../../src/builtin/index.js";
import { getRecommendedRule } from "../../src/builtin/recommend.js";
import { getKeywordScanPlan } from "../../src/index.js";
import { createKeywordScanner } from "../../src/keyword-scan.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const builtinDir = path.join(__dirname, "../../src/builtin");

describe("builtin", () => {
    it("each rule directory is registered with the id of its former package", () => {
        const dirs = fs
            .readdirSync(path.join(builtinDir, "rules"), { withFileTypes: true })
            .filter((dirent) => dirent.isDirectory())
            .map((dirent) => dirent.name)
            .sort();
        const ids = builtinRules.map((rule) => rule.meta.id).sort();
        assert.deepStrictEqual(
            ids,
            dirs.map((dir) => `@secretlint/secretlint-rule-${dir}`),
        );
    });
    it("meta.recommended is true only for the rules of the recommended preset", () => {
        const recommendedIds = new Set(recommendedRules.map((rule) => rule.meta.id));
        for (const rule of builtinRules) {
            assert.strictEqual(
                rule.meta.recommended,
                recommendedIds.has(rule.meta.id),
                `${rule.meta.id}: meta.recommended must match whether the rule is in the recommended preset`,
            );
        }
    });
    it("ids are unique and resolvable", () => {
        assert.strictEqual(new Set(builtinRuleIds).size, builtinRuleIds.length);
        for (const id of builtinRuleIds) {
            assert.strictEqual(getBuiltinRule(id)?.meta.id, id);
        }
        assert.strictEqual(getBuiltinRule("@secretlint/secretlint-rule-not-found"), undefined);
    });
    it("getRecommendedRule returns the same creators as getBuiltinRule, only for the recommended preset", () => {
        for (const rule of [...recommendedRules, presetRecommend]) {
            assert.strictEqual(getRecommendedRule(rule.meta.id), getBuiltinRule(rule.meta.id));
        }
        assert.strictEqual(getRecommendedRule(presetCanary.meta.id), undefined);
        assert.strictEqual(getRecommendedRule("@secretlint/secretlint-rule-crates-io"), undefined);
    });
    it("presets register their rules", () => {
        for (const [preset, rules] of [
            [presetRecommend, recommendedRules],
            [presetCanary, canaryRules],
        ] as const) {
            const registered: string[] = [];
            preset.create(
                {
                    sharedOptions: {},
                    registerRule(rule) {
                        registered.push(rule.meta.id);
                    },
                },
                {},
            );
            assert.deepStrictEqual(
                registered,
                rules.map((rule) => rule.meta.id),
            );
        }
    });
    it("does not import Node.js modules statically, so it works in browsers", () => {
        const files = fs
            .readdirSync(builtinDir, { recursive: true, encoding: "utf-8" })
            .filter((file) => file.endsWith(".ts"));
        assert.ok(files.length > 0);
        for (const file of files) {
            const content = fs.readFileSync(path.join(builtinDir, file), "utf-8");
            assert.doesNotMatch(content, /^import [^;]*from "node:/m, `${file} imports a Node.js module`);
        }
    });
    it("lets a large file be scanned in parts, so that it is not read as a whole", () => {
        // One rule whose keyword or guard has a line feed turns it off for all rules
        for (const rule of canaryRules) {
            const plan = getKeywordScanPlan({ config: { rules: [{ id: rule.meta.id, rule }] } });
            if (plan !== undefined) {
                assert.ok(createKeywordScanner(plan).scansInParts, `${rule.meta.id} can not be scanned in parts`);
            }
        }
    });
});
