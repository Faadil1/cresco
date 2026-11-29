#!/usr/bin/env node
// Supervised pilot build (re-audit N1): the public Family build with
// NEXT_PUBLIC_CRESCO_FAMILY_PILOT=1, which removes the optional TradingView
// chart so no third-party request is possible during pilot sessions.
// Works the same on Windows and Linux (no shell syntax for the variable).
import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
const here = dirname(fileURLToPath(import.meta.url));
execFileSync(process.execPath, [join(here, "build-public-family.mjs")], {
  env: { ...process.env, NEXT_PUBLIC_CRESCO_FAMILY_PILOT: "1" },
  stdio: "inherit",
});
console.log("CRESCO_FAMILY_PILOT_BUILD=1 (TradingView chart unavailable)");
