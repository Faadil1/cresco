// Specs that exercise ONLY the isolated Family Worker build (Vite/Cloudflare
// artifact with NEXT_PUBLIC_CRESCO_FAMILY_ONLY=1, served by local Wrangler).
// The canonical Next app intentionally closes /try/*, so these specs must never
// run under playwright.config.mjs. Both configs import this single list;
// src/lib/playwright-config-split.test.ts fails if a Family spec is added to one
// config and forgotten in the other.
export const FAMILY_WORKER_MOBILE_SPECS = [
  "family-public-demo.spec.mjs",
  "family-story-journey.spec.mjs",
  "family-real-world.spec.mjs",
  "family-redesign.spec.mjs",
  "family-acceptance-130.spec.mjs",
  "family-acceptance-132.spec.mjs",
  "family-acceptance-135.spec.mjs",
  "family-acceptance-136.spec.mjs",
  "family-audit-71a01bf.spec.mjs",
  "family-pilot-readiness.spec.mjs",
  "family-real-journey.spec.mjs",
];
export const FAMILY_WORKER_DESKTOP_SPECS = [
  "family-story-journey.spec.mjs",
  "family-real-world.spec.mjs",
  "family-redesign.spec.mjs",
  "family-acceptance-130.spec.mjs",
  "family-acceptance-132.spec.mjs",
  "family-acceptance-135.spec.mjs",
  "family-acceptance-136.spec.mjs",
  "family-audit-71a01bf.spec.mjs",
  "family-pilot-readiness.spec.mjs",
  "family-real-journey.spec.mjs",
];
export const FAMILY_WORKER_SPECS = [...new Set([...FAMILY_WORKER_MOBILE_SPECS, ...FAMILY_WORKER_DESKTOP_SPECS])];

// F16: adversarial access, isolation and header checks that run ONLY against the private staging
// artifact through the local review harness (playwright.family-staging.config.mjs).
export const FAMILY_STAGING_ONLY_SPECS = ["family-staging-security.spec.mjs"];

// Public Family beta: public-exposure, abuse and disclosure checks that run ONLY against the beta
// artifact (playwright.family-beta.config.mjs).
export const FAMILY_BETA_ONLY_SPECS = ["family-beta-public.spec.mjs"];
