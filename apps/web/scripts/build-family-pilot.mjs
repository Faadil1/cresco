#!/usr/bin/env node
// Supervised pilot build (re-audit N1): the public Family build with
// NEXT_PUBLIC_CRESCO_FAMILY_PILOT=1: no third-party chart, hypothetical practice prices
// only, outside links shown as text. assert-family-pilot-build.mjs then checks both bundles.
// Works the same on Windows and Linux (no shell syntax for the variable).
import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
const here = dirname(fileURLToPath(import.meta.url));
execFileSync(process.execPath, [join(here, "build-public-family.mjs")], {
  env: { ...process.env, NEXT_PUBLIC_CRESCO_FAMILY_PILOT: "1" },
  stdio: "inherit",
});
// Verify both bundles before declaring the pilot build ready.
execFileSync(process.execPath, [join(here, "assert-family-pilot-build.mjs")], { stdio: "inherit" });
console.log("CRESCO_FAMILY_PILOT_BUILD=1 (no third-party chart, hypothetical prices only, outside links as text)");
