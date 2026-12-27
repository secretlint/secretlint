import { presetCanary } from "@secretlint/core/builtin";
import { make } from "./js-common.mjs";
globalThis.jsC = make("@secretlint/secretlint-rule-preset-canary", presetCanary);
