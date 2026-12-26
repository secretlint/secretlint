import type { SecretLintRuleCreator, SecretLintRulePresetCreator, SecretLintUnionRuleCreator } from "@secretlint/types";
import { creator as ruleAws } from "./rules/aws/index.js";
import { creator as ruleGcp } from "./rules/gcp/index.js";
import { creator as rulePrivatekey } from "./rules/privatekey/index.js";
import { creator as ruleNpm } from "./rules/npm/index.js";
import { creator as ruleBasicauth } from "./rules/basicauth/index.js";
import { creator as ruleSlack } from "./rules/slack/index.js";
import { creator as ruleSendgrid } from "./rules/sendgrid/index.js";
import { creator as ruleShopify } from "./rules/shopify/index.js";
import { creator as ruleStripe } from "./rules/stripe/index.js";
import { creator as ruleGithub } from "./rules/github/index.js";
import { creator as ruleGitlab } from "./rules/gitlab/index.js";
import { creator as ruleGrafana } from "./rules/grafana/index.js";
import { creator as ruleOpenai } from "./rules/openai/index.js";
import { creator as ruleAnthropic } from "./rules/anthropic/index.js";
import { creator as ruleGroq } from "./rules/groq/index.js";
import { creator as ruleHuggingface } from "./rules/huggingface/index.js";
import { creator as ruleLinear } from "./rules/linear/index.js";
import { creator as ruleNotion } from "./rules/notion/index.js";
import { creator as rule1password } from "./rules/1password/index.js";
import { creator as ruleDatabaseConnectionString } from "./rules/database-connection-string/index.js";
import { creator as ruleHashicorpVault } from "./rules/hashicorp-vault/index.js";
import { creator as ruleVercel } from "./rules/vercel/index.js";
import { creator as ruleDatabricks } from "./rules/databricks/index.js";
import { creator as ruleDocker } from "./rules/docker/index.js";
import { creator as ruleFigma } from "./rules/figma/index.js";
import { creator as ruleCloudflare } from "./rules/cloudflare/index.js";
import { creator as ruleTailscale } from "./rules/tailscale/index.js";
import { creator as ruleDigitalocean } from "./rules/digitalocean/index.js";
import { creator as ruleDoppler } from "./rules/doppler/index.js";
import { creator as ruleNuntiq } from "./rules/nuntiq/index.js";
import { creator as rulePostman } from "./rules/postman/index.js";
import { creator as rulePypi } from "./rules/pypi/index.js";
import { creator as ruleReplicate } from "./rules/replicate/index.js";
import { creator as ruleRubygems } from "./rules/rubygems/index.js";
import { creator as ruleSentry } from "./rules/sentry/index.js";
import { creator as ruleSupabase } from "./rules/supabase/index.js";
import { creator as ruleTelegram } from "./rules/telegram/index.js";
import { creator as ruleFilterComments } from "./rules/filter-comments/index.js";
import { createPreset } from "./create-preset.js";

// This module imports only the recommended rules, so that a run with the recommended preset
// does not load the files of the other built-in rules.

/**
 * Rules of `@secretlint/secretlint-rule-preset-recommend`, in the order the preset registers them.
 */
export const recommendedRules: readonly SecretLintRuleCreator<unknown>[] = [
    ruleAws,
    ruleGcp,
    rulePrivatekey,
    ruleNpm,
    ruleBasicauth,
    ruleSlack,
    ruleSendgrid,
    ruleShopify,
    ruleStripe,
    ruleGithub,
    ruleGitlab,
    ruleGrafana,
    ruleOpenai,
    ruleAnthropic,
    ruleGroq,
    ruleHuggingface,
    ruleLinear,
    ruleNotion,
    rule1password,
    ruleDatabaseConnectionString,
    ruleHashicorpVault,
    ruleVercel,
    ruleDatabricks,
    ruleDocker,
    ruleFigma,
    ruleCloudflare,
    ruleTailscale,
    ruleDigitalocean,
    ruleDoppler,
    ruleNuntiq,
    rulePostman,
    rulePypi,
    ruleReplicate,
    ruleRubygems,
    ruleSentry,
    ruleSupabase,
    ruleTelegram,
    ruleFilterComments,
];

/**
 * `@secretlint/secretlint-rule-preset-recommend`
 */
export const presetRecommend: SecretLintRulePresetCreator = createPreset(
    "@secretlint/secretlint-rule-preset-recommend",
    recommendedRules,
);
const recommendTable: ReadonlyMap<string, SecretLintUnionRuleCreator> = new Map<string, SecretLintUnionRuleCreator>(
    [...recommendedRules, presetRecommend].map((creator) => [creator.meta.id, creator]),
);

/**
 * Return the recommended preset or a rule of it for the id, or `undefined` for any other id.
 * The creators are the same objects as the ones of `getBuiltinRule` of `@secretlint/core/builtin`.
 */
export const getRecommendedRule = (id: string): SecretLintUnionRuleCreator | undefined => {
    return recommendTable.get(id);
};
