#!/usr/bin/env node
// F16: read-only preflight for a FUTURE, separately authorized private staging deployment.
// It deploys nothing, calls no API and stores nothing. It checks the values the owner intends to use
// and prints the exact reviewed command sequence. Values are passed in the environment so they are
// not written into the repository:
//   STAGING_HOSTNAME=<reviewed hostname>  STAGING_ACCESS_TEAM_DOMAIN=<team>.cloudflareaccess.com
//   STAGING_ACCESS_AUD=<64-hex AUD tag>    STAGING_ALLOWLIST_COUNT=<number of approved cofounders>
// Exit 0 only if every check passes.
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const web = join(dirname(fileURLToPath(import.meta.url)), "..");
const failures = [];
const check = (ok, message) => { console.log(`${ok ? "PASS" : "FAIL"}  ${message}`); if (!ok) failures.push(message); };
const host = (process.env.STAGING_HOSTNAME ?? "").trim().toLowerCase();
const team = (process.env.STAGING_ACCESS_TEAM_DOMAIN ?? "").trim().toLowerCase();
const aud = (process.env.STAGING_ACCESS_AUD ?? "").trim().toLowerCase();
const count = Number(process.env.STAGING_ALLOWLIST_COUNT ?? "0");
const config = existsSync(join(web, "dist/server/wrangler.json")) ? JSON.parse(readFileSync(join(web, "dist/server/wrangler.json"), "utf8")) : null;

check(!!config && config.name === "cresco-family-staging", "the built artifact targets the new Worker cresco-family-staging");
check(!!config && config.workers_dev === false && config.preview_urls === false && !config.routes?.length, "the artifact is sealed (no workers.dev, preview URLs or routes)");
check(/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(host) && !/(workers\.dev|pages\.dev|vercel\.app)$/.test(host), `hostname "${host}" is a custom hostname, not workers.dev/pages.dev/vercel.app`);
check(!/^(cresco\.|cresco-family-web\.|cresco-family-api\.|keys-api)/.test(host), "hostname is not one of the existing production hostnames");
check(/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.cloudflareaccess\.com$/.test(team), "Access team domain is <team>.cloudflareaccess.com");
check(/^[0-9a-f]{64}$/.test(aud), "Access AUD tag is 64 hex characters");
check(Number.isInteger(count) && count >= 1 && count <= 20, `between 1 and 20 approved adult cofounders (got ${count})`);
check(!!config && config.upload_source_maps === false, "the artifact config does not upload source maps");
// Informational: the Worker has no static-key support at all (it only fetches <team>/cdn-cgi/access/certs),
// so a key-set variable could not override Access keys; it is still a mistake worth catching early.
check(!Object.keys(process.env).some(k => /^(CRESCO_|STAGING_).*(JWK|CERT)/.test(k)), "no key-set variable is staged in this shell (the Worker would ignore it anyway)");
if (failures.length) {
  console.log(`STAGING_PREFLIGHT_FAILED (${failures.length})`);
  process.exit(1);
}
console.log(`STAGING_PREFLIGHT_PASSED (local values only; this checks nothing in the Cloudflare account). Reviewed sequence, only after explicit written authorization (docs/family/F16_PRIVATE_STAGING_HARDENING.md, D4):
  0. Read-only account inventory: node scripts/family-staging-cloudflare-inventory.mjs  -> must print INVENTORY_COMPLETE with
     workerNameAvailable and hostnameAvailable true, the zone and plans, the Access team ${team}, and no cost. Otherwise STOP.
  1. Cloudflare Zero Trust: Access application (self-hosted) for ${host}, policy Allow = the ${count} approved emails only, session 8h (<= 24h), no bypass/service-auth rules.
  2. node scripts/verify-family-staging-artifact.mjs <candidate SHA> <artifact sha256>
     node scripts/family-staging-deploy-dry-run.mjs <candidate SHA> <artifact sha256>   (must print STAGING_DRY_RUN_PASSED)
  3. npx wrangler deploy --config dist/server/wrangler.json --var CRESCO_ACCESS_TEAM_DOMAIN:${team} --var CRESCO_ACCESS_AUD:${aud}
     (creates the new Worker sealed: no route, no workers.dev, no preview URLs; with no allowlist yet every request is 503)
     Do NOT run "wrangler secret put" before this step: on a Worker that does not exist yet it creates one with a placeholder script.
  4. npx wrangler secret put CRESCO_STAGING_ALLOWED_EMAIL_SHA256 --config dist/server/wrangler.json   (paste SHA-256 hex digests; never emails)
  5. npx wrangler secret list --name cresco-family-staging -> exactly one secret, CRESCO_STAGING_ALLOWED_EMAIL_SHA256.
  6. Attach the custom domain ${host} to cresco-family-staging only AFTER step 1 is active, then run the post-deployment verification (D5).`);
