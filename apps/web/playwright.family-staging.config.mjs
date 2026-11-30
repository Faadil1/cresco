import { defineConfig, devices } from "@playwright/test";
import { FAMILY_STAGING_ONLY_SPECS, FAMILY_WORKER_DESKTOP_SPECS, FAMILY_WORKER_MOBILE_SPECS } from "./e2e/family-worker-specs.mjs";

// F16: the exact private staging artifact (`npm run build:family-staging`) behind the LOCAL review
// harness (scripts/serve-family-staging-review.mjs): :3100 is a simulated Cloudflare Access edge for
// a fictional approved adult cofounder, :3101 is the staging Worker reached without Access.
// Run with FAMILY_PILOT_BUILD=1: the staging artifact is the pilot configuration, so the whole
// Family suite runs with its strict "no request leaves this machine" checks.
// The pilot and public configs (playwright.family-public.config.mjs) are unchanged.
// STAGING_WEBKIT=1 adds the iPhone WebKit project (needs Playwright's WebKit installed).
const webkit = process.env.STAGING_WEBKIT === "1";
export default defineConfig({
  testDir: "./e2e",
  timeout: 45_000,
  retries: 0,
  workers: 2,
  use: { baseURL: "http://127.0.0.1:3100", trace: "off" },
  projects: [
    { name: "staging-security", testMatch: FAMILY_STAGING_ONLY_SPECS, use: { ...devices["Desktop Chrome"], browserName: "chromium" } },
    { name: "staging-mobile-chromium", testMatch: FAMILY_WORKER_MOBILE_SPECS, use: { ...devices["iPhone 13"], browserName: "chromium" } },
    { name: "staging-desktop-chromium", testMatch: FAMILY_WORKER_DESKTOP_SPECS, use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 900 }, browserName: "chromium" } },
    ...(webkit ? [{ name: "staging-mobile-webkit", testMatch: FAMILY_WORKER_MOBILE_SPECS, use: { ...devices["iPhone 13"], browserName: "webkit" } }] : []),
  ],
  webServer: {
    command: "node scripts/serve-family-staging-review.mjs",
    url: "http://127.0.0.1:3100/try",
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
