import { applyMask, lint } from "./index.js";

window.secretlint = { applyMask, lint };
document.body.dataset.ready = "true";
