import { defineConfig, devices } from "@playwright/test";
import { FAMILY_BETA_ONLY_SPECS, FAMILY_WORKER_DESKTOP_SPECS, FAMILY_WORKER_MOBILE_SPECS } from "./e2e/family-worker-specs.mjs";

// Public Family beta: the exact beta artifact (`npm run build:family-beta`) under local wrangler
// (scripts/serve-family-beta-review.mjs). Run with FAMILY_PILOT_BUILD=1: the beta is the pilot
// configuration, so the whole Family suite keeps its strict "no request leaves this machine" checks.
// STAGING_WEBKIT=1 adds the iPhone WebKit project (needs Playwright's WebKit installed).
const webkit = process.env.STAGING_WEBKIT === "1";
export default defineConfig({
  testDir: "./e2e",
  timeout: 45_000,
  retries: 0,
  workers: 2,
  use: { baseURL: "http://127.0.0.1:3100", trace: "off" },
  projects: [
    { name: "beta-security", testMatch: FAMILY_BETA_ONLY_SPECS, use: { ...devices["Desktop Chrome"], browserName: "chromium" } },
    { name: "beta-mobile-chromium", testMatch: FAMILY_WORKER_MOBILE_SPECS, use: { ...devices["iPhone 13"], browserName: "chromium" } },
    { name: "beta-desktop-chromium", testMatch: FAMILY_WORKER_DESKTOP_SPECS, use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 900 }, browserName: "chromium" } },
    ...(webkit ? [{ name: "beta-mobile-webkit", testMatch: FAMILY_WORKER_MOBILE_SPECS, use: { ...devices["iPhone 13"], browserName: "webkit" } }] : []),
  ],
  webServer: {
    command: "node scripts/serve-family-beta-review.mjs",
    url: "http://127.0.0.1:3201/beta",
    reuseExistingServer: false,
    timeout: 180_000,
  },
});
