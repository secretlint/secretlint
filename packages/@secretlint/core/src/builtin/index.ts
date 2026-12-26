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
import { creator as rulePosthog } from "./rules/posthog/index.js";
import { creator as ruleMongodbAtlas } from "./rules/mongodb-atlas/index.js";
import { creator as ruleResend } from "./rules/resend/index.js";
import { creator as ruleLangsmith } from "./rules/langsmith/index.js";
import { creator as ruleOpenrouter } from "./rules/openrouter/index.js";
import { creator as ruleXai } from "./rules/xai/index.js";
import { creator as ruleAzureKey } from "./rules/azure-key/index.js";
import { creator as ruleTerraformCloud } from "./rules/terraform-cloud/index.js";
import { creator as ruleAtlassian } from "./rules/atlassian/index.js";
import { creator as ruleHeroku } from "./rules/heroku/index.js";
import { creator as ruleCratesIo } from "./rules/crates-io/index.js";
import { creator as rulePlanetscale } from "./rules/planetscale/index.js";
import { creator as ruleMapbox } from "./rules/mapbox/index.js";
import { creator as ruleBuildkite } from "./rules/buildkite/index.js";
import { creator as ruleSourcegraph } from "./rules/sourcegraph/index.js";
import { creator as ruleDynatrace } from "./rules/dynatrace/index.js";
import { creator as rulePerplexity } from "./rules/perplexity/index.js";
import { creator as ruleTypeform } from "./rules/typeform/index.js";
import { creator as rulePaddle } from "./rules/paddle/index.js";
import { creator as rulePolar } from "./rules/polar/index.js";
import { creator as ruleShippo } from "./rules/shippo/index.js";
import { creator as ruleNeon } from "./rules/neon/index.js";
import { creator as ruleNetlify } from "./rules/netlify/index.js";
import { creator as ruleFlyio } from "./rules/flyio/index.js";
import { creator as ruleSonarqube } from "./rules/sonarqube/index.js";
import { creator as ruleLangfuse } from "./rules/langfuse/index.js";
import { creator as ruleTogether } from "./rules/together/index.js";
import { creator as ruleAge } from "./rules/age/index.js";
import { creator as ruleTavily } from "./rules/tavily/index.js";
import { creator as ruleFirecrawl } from "./rules/firecrawl/index.js";
import { creator as ruleDiscord } from "./rules/discord/index.js";
import { creator as ruleNuget } from "./rules/nuget/index.js";
import { creator as rulePinecone } from "./rules/pinecone/index.js";
import { creator as rulePulumi } from "./rules/pulumi/index.js";
import { creator as ruleWandb } from "./rules/wandb/index.js";
import { creator as ruleRunpod } from "./rules/runpod/index.js";
import { creator as rulePrefect } from "./rules/prefect/index.js";
import { creator as ruleCircleci } from "./rules/circleci/index.js";
import { creator as ruleBrevo } from "./rules/brevo/index.js";
import { creator as ruleHubspot } from "./rules/hubspot/index.js";
import { creator as ruleNewrelic } from "./rules/newrelic/index.js";
import { creator as ruleContentful } from "./rules/contentful/index.js";
import { creator as ruleAirtable } from "./rules/airtable/index.js";
import { creator as ruleSquare } from "./rules/square/index.js";
import { creator as ruleConvex } from "./rules/convex/index.js";
import { creator as ruleAikido } from "./rules/aikido/index.js";
import { creator as ruleApify } from "./rules/apify/index.js";
import { creator as ruleClojars } from "./rules/clojars/index.js";
import { creator as ruleCockroachdb } from "./rules/cockroachdb/index.js";
import { creator as ruleConfluent } from "./rules/confluent/index.js";
import { creator as ruleFlutterwave } from "./rules/flutterwave/index.js";
import { creator as ruleGitbook } from "./rules/gitbook/index.js";
import { creator as ruleJfrog } from "./rules/jfrog/index.js";
import { creator as ruleLoops } from "./rules/loops/index.js";
import { creator as rulePortainer } from "./rules/portainer/index.js";
import { creator as ruleThunderstore } from "./rules/thunderstore/index.js";
import { creator as ruleWakatime } from "./rules/wakatime/index.js";
import { creator as ruleXendit } from "./rules/xendit/index.js";
import { creator as ruleYandexCloud } from "./rules/yandex-cloud/index.js";
import { creator as ruleAdobe } from "./rules/adobe/index.js";
import { creator as ruleAsaas } from "./rules/asaas/index.js";
import { creator as ruleBrowserbase } from "./rules/browserbase/index.js";
import { creator as ruleCalCom } from "./rules/cal-com/index.js";
import { creator as ruleCanva } from "./rules/canva/index.js";
import { creator as ruleCerebras } from "./rules/cerebras/index.js";
import { creator as ruleDatastaxAstra } from "./rules/datastax-astra/index.js";
import { creator as ruleDaytona } from "./rules/daytona/index.js";
import { creator as ruleDenoDeploy } from "./rules/deno-deploy/index.js";
import { creator as ruleDevcycle } from "./rules/devcycle/index.js";
import { creator as ruleDevin } from "./rules/devin/index.js";
import { creator as ruleDropbox } from "./rules/dropbox/index.js";
import { creator as ruleDuffel } from "./rules/duffel/index.js";
import { creator as ruleE2b } from "./rules/e2b/index.js";
import { creator as ruleFrameIo } from "./rules/frame-io/index.js";
import { creator as ruleHelicone } from "./rules/helicone/index.js";
import { creator as ruleInfracost } from "./rules/infracost/index.js";
import { creator as ruleKongKonnect } from "./rules/kong-konnect/index.js";
import { creator as ruleLabelbox } from "./rules/labelbox/index.js";
import { creator as ruleLaunchdarkly } from "./rules/launchdarkly/index.js";
import { creator as ruleLichess } from "./rules/lichess/index.js";
import { creator as ruleLlamacloud } from "./rules/llamacloud/index.js";
import { creator as ruleMailersend } from "./rules/mailersend/index.js";
import { creator as ruleMercury } from "./rules/mercury/index.js";
import { creator as ruleNvidia } from "./rules/nvidia/index.js";
import { creator as ruleNylas } from "./rules/nylas/index.js";
import { creator as ruleOctopusDeploy } from "./rules/octopus-deploy/index.js";
import { creator as ruleOnesignal } from "./rules/onesignal/index.js";
import { creator as rulePackagist } from "./rules/packagist/index.js";
import { creator as rulePersona } from "./rules/persona/index.js";
import { creator as rulePinterest } from "./rules/pinterest/index.js";
import { creator as ruleRamp } from "./rules/ramp/index.js";
import { creator as ruleReadme } from "./rules/readme/index.js";
import { creator as ruleRender } from "./rules/render/index.js";
import { creator as ruleRootly } from "./rules/rootly/index.js";
import { creator as ruleSettlemint } from "./rules/settlemint/index.js";
import { creator as ruleTelnyx } from "./rules/telnyx/index.js";
import { creator as ruleTriggerDev } from "./rules/trigger-dev/index.js";
import { creator as ruleTuist } from "./rules/tuist/index.js";
import { creator as ruleValTown } from "./rules/val-town/index.js";
import { creator as ruleZuplo } from "./rules/zuplo/index.js";
import { creator as ruleAdafruitIo } from "./rules/adafruit-io/index.js";
import { creator as ruleBitbucketDataCenter } from "./rules/bitbucket-data-center/index.js";
import { creator as ruleDefinedNetworking } from "./rules/defined-networking/index.js";
import { creator as ruleEasypost } from "./rules/easypost/index.js";
import { creator as ruleIonic } from "./rules/ionic/index.js";
import { creator as ruleMergify } from "./rules/mergify/index.js";
import { creator as ruleSamsara } from "./rules/samsara/index.js";
import { creator as ruleUnkey } from "./rules/unkey/index.js";
import { creator as ruleFilterComments } from "./rules/filter-comments/index.js";
import { creator as ruleAzure } from "./rules/azure/index.js";
import { creator as rulePattern } from "./rules/pattern/index.js";

/**
 * Built-in rules of secretlint.
 *
 * The rules are part of `@secretlint/core`, and the config loader resolves their ids
 * (for example `@secretlint/secretlint-rule-aws`) from this table without installing a package.
 * The ids are the same as the ids of the former rule packages, so configs do not change.
 */
export const builtinRules: readonly SecretLintRuleCreator<unknown>[] = [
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
    ruleAzure,
    rulePattern,
    rulePosthog,
    ruleMongodbAtlas,
    ruleResend,
    ruleLangsmith,
    ruleOpenrouter,
    ruleXai,
    ruleAzureKey,
    ruleTerraformCloud,
    ruleAtlassian,
    ruleHeroku,
    ruleCratesIo,
    rulePlanetscale,
    ruleMapbox,
    ruleBuildkite,
    ruleSourcegraph,
    ruleDynatrace,
    rulePerplexity,
    ruleTypeform,
    rulePaddle,
    rulePolar,
    ruleShippo,
    ruleNeon,
    ruleNetlify,
    ruleFlyio,
    ruleSonarqube,
    ruleLangfuse,
    ruleTogether,
    ruleAge,
    ruleTavily,
    ruleFirecrawl,
    ruleDiscord,
    ruleNuget,
    rulePinecone,
    rulePulumi,
    ruleWandb,
    ruleRunpod,
    rulePrefect,
    ruleCircleci,
    ruleBrevo,
    ruleHubspot,
    ruleNewrelic,
    ruleContentful,
    ruleAirtable,
    ruleSquare,
    ruleConvex,
    ruleAikido,
    ruleApify,
    ruleClojars,
    ruleCockroachdb,
    ruleConfluent,
    ruleFlutterwave,
    ruleGitbook,
    ruleJfrog,
    ruleLoops,
    rulePortainer,
    ruleThunderstore,
    ruleWakatime,
    ruleXendit,
    ruleYandexCloud,
    ruleAdobe,
    ruleAsaas,
    ruleBrowserbase,
    ruleCalCom,
    ruleCanva,
    ruleCerebras,
    ruleDatastaxAstra,
    ruleDaytona,
    ruleDenoDeploy,
    ruleDevcycle,
    ruleDevin,
    ruleDropbox,
    ruleDuffel,
    ruleE2b,
    ruleFrameIo,
    ruleHelicone,
    ruleInfracost,
    ruleKongKonnect,
    ruleLabelbox,
    ruleLaunchdarkly,
    ruleLichess,
    ruleLlamacloud,
    ruleMailersend,
    ruleMercury,
    ruleNvidia,
    ruleNylas,
    ruleOctopusDeploy,
    ruleOnesignal,
    rulePackagist,
    rulePersona,
    rulePinterest,
    ruleRamp,
    ruleReadme,
    ruleRender,
    ruleRootly,
    ruleSettlemint,
    ruleTelnyx,
    ruleTriggerDev,
    ruleTuist,
    ruleValTown,
    ruleZuplo,
    ruleAdafruitIo,
    ruleBitbucketDataCenter,
    ruleDefinedNetworking,
    ruleEasypost,
    ruleIonic,
    ruleMergify,
    ruleSamsara,
    ruleUnkey,
];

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
 * Built-in rules that are only in the canary preset, not in the recommended preset yet.
 * A new rule is added here first, and is moved to `recommendedRules` at a major release.
 */
const canaryOnlyRules: readonly SecretLintRuleCreator<unknown>[] = [
    rulePosthog,
    ruleMongodbAtlas,
    ruleResend,
    ruleLangsmith,
    ruleOpenrouter,
    ruleXai,
    ruleAzureKey,
    ruleTerraformCloud,
    ruleAtlassian,
    ruleHeroku,
    ruleCratesIo,
    rulePlanetscale,
    ruleMapbox,
    ruleBuildkite,
    ruleSourcegraph,
    ruleDynatrace,
    rulePerplexity,
    ruleTypeform,
    rulePaddle,
    rulePolar,
    ruleShippo,
    ruleNeon,
    ruleNetlify,
    ruleFlyio,
    ruleSonarqube,
    ruleLangfuse,
    ruleTogether,
    ruleAge,
    ruleTavily,
    ruleFirecrawl,
    ruleDiscord,
    ruleNuget,
    rulePinecone,
    rulePulumi,
    ruleWandb,
    ruleRunpod,
    rulePrefect,
    ruleCircleci,
    ruleBrevo,
    ruleHubspot,
    ruleNewrelic,
    ruleContentful,
    ruleAirtable,
    ruleSquare,
    ruleConvex,
    ruleAikido,
    ruleApify,
    ruleClojars,
    ruleCockroachdb,
    ruleConfluent,
    ruleFlutterwave,
    ruleGitbook,
    ruleJfrog,
    ruleLoops,
    rulePortainer,
    ruleThunderstore,
    ruleWakatime,
    ruleXendit,
    ruleYandexCloud,
    ruleAdobe,
    ruleAsaas,
    ruleBrowserbase,
    ruleCalCom,
    ruleCanva,
    ruleCerebras,
    ruleDatastaxAstra,
    ruleDaytona,
    ruleDenoDeploy,
    ruleDevcycle,
    ruleDevin,
    ruleDropbox,
    ruleDuffel,
    ruleE2b,
    ruleFrameIo,
    ruleHelicone,
    ruleInfracost,
    ruleKongKonnect,
    ruleLabelbox,
    ruleLaunchdarkly,
    ruleLichess,
    ruleLlamacloud,
    ruleMailersend,
    ruleMercury,
    ruleNvidia,
    ruleNylas,
    ruleOctopusDeploy,
    ruleOnesignal,
    rulePackagist,
    rulePersona,
    rulePinterest,
    ruleRamp,
    ruleReadme,
    ruleRender,
    ruleRootly,
    ruleSettlemint,
    ruleTelnyx,
    ruleTriggerDev,
    ruleTuist,
    ruleValTown,
    ruleZuplo,
    ruleAdafruitIo,
    ruleBitbucketDataCenter,
    ruleDefinedNetworking,
    ruleEasypost,
    ruleIonic,
    ruleMergify,
    ruleSamsara,
    ruleUnkey,
];

/**
 * Rules of `@secretlint/secretlint-rule-preset-canary`.
 */
export const canaryRules: readonly SecretLintRuleCreator<unknown>[] = [
    // The filter rule is the last rule of the recommended preset, and stays the last rule.
    ...recommendedRules.filter((rule) => rule !== ruleFilterComments),
    ...canaryOnlyRules,
    ruleFilterComments,
];

const createPreset = (id: string, rules: readonly SecretLintRuleCreator<unknown>[]): SecretLintRulePresetCreator => {
    return {
        meta: {
            id,
            recommended: true,
            type: "preset",
        },
        rules: [...rules],
        create(context) {
            rules.forEach((rule) => {
                context.registerRule(rule);
            });
        },
    };
};

/**
 * `@secretlint/secretlint-rule-preset-recommend`
 */
export const presetRecommend: SecretLintRulePresetCreator = createPreset(
    "@secretlint/secretlint-rule-preset-recommend",
    recommendedRules,
);
/**
 * `@secretlint/secretlint-rule-preset-canary`
 */
export const presetCanary: SecretLintRulePresetCreator = createPreset(
    "@secretlint/secretlint-rule-preset-canary",
    canaryRules,
);

const builtinTable: ReadonlyMap<string, SecretLintUnionRuleCreator> = new Map<string, SecretLintUnionRuleCreator>(
    [...builtinRules, presetRecommend, presetCanary].map((creator) => [creator.meta.id, creator]),
);

/**
 * Return the built-in rule or preset for the id, or `undefined` if the id is not built-in.
 * The id must be the full id, for example `@secretlint/secretlint-rule-aws`.
 */
export const getBuiltinRule = (id: string): SecretLintUnionRuleCreator | undefined => {
    return builtinTable.get(id);
};

/**
 * The ids of all built-in rules and presets.
 */
export const builtinRuleIds: readonly string[] = [...builtinTable.keys()];
