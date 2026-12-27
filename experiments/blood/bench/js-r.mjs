import { presetRecommend } from "@secretlint/core/builtin/recommend";
import { make } from "./js-common.mjs";
globalThis.jsR = make("@secretlint/secretlint-rule-preset-recommend", presetRecommend);
