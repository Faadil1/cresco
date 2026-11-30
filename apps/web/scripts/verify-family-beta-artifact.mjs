#!/usr/bin/env node
// Public Family beta: prove the artifact about to be uploaded is the one the beta build produced and
// checked, from a clean checkout of the candidate commit. Usage:
//   node scripts/verify-family-beta-artifact.mjs [expected candidate SHA] [expected artifact sha256]
// Read-only: changes nothing, starts nothing, uses no network. Exit 0 only if all checks pass.
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { artifactDigest, gitIdentity } from "./family-pilot-artifact.mjs";

const web = join(dirname(fileURLToPath(import.meta.url)), "..");
const MANIFEST = "dist/FAMILY_BETA_MANIFEST.json";
const [expectedCommit, expectedArtifact] = process.argv.slice(2);
const failures = [];
const check = (ok, message) => { console.log(`${ok ? "PASS" : "FAIL"}  ${message}`); if (!ok) failures.push(message); };
const path = join(web, MANIFEST);
if (!existsSync(path)) {
  console.log(`FAIL  ${MANIFEST} is missing: run "npm run build:family-beta" first`);
  process.exit(1);
}
const manifest = JSON.parse(readFileSync(path, "utf8"));
const config = JSON.parse(readFileSync(join(web, "dist/server/wrangler.json"), "utf8"));
const source = gitIdentity(web);
const now = artifactDigest(web);
check(manifest.kind === "cresco-family-beta-artifact", "manifest is a Cresco Family public beta manifest");
check(manifest.worker === "cresco-family-beta" && config.name === "cresco-family-beta", "artifact targets only the new Worker cresco-family-beta");
check(config.workers_dev === true && config.preview_urls === false && !config.routes?.length && !config.route, "artifact is served only on workers.dev: no preview URLs, no routes");
check(JSON.stringify(config.assets?.run_worker_first) === JSON.stringify(["/*", "!/_next/static/*", "!/icon.svg"]), "only hashed build assets and the icon bypass the Worker");
check(Object.keys(config.vars ?? {}).length === 0, "artifact carries no variables");
check((config.ratelimits ?? []).length === 1 && config.ratelimits[0].name === "PUBLIC_RATE_LIMITER" && config.ratelimits[0].simple?.limit <= 300, "exactly one per-client rate limiter (<= 300/min)");
check(Number(config.limits?.cpu_ms) > 0 && Number(config.limits?.cpu_ms) <= 100, "CPU per request capped (<= 100 ms)");
check(config.observability?.enabled === false, "no request logs (observability off)");
check(config.upload_source_maps === false, "upload_source_maps is false (no source maps ship)");
check(manifest.scan?.tradingviewHits === 0 && manifest.scan?.pilotMarker === true, "the build's own scan passed (0 TradingView, pilot wording present)");
check(Array.isArray(manifest.routes) && manifest.routes.length === 25 && manifest.routes.every(r => r === "/" || r === "/beta" || r.startsWith("/try")), "route table is the 24 Family routes plus /beta only");
check(!manifest.bundledPackages?.some(p => p.startsWith("@solana/") || ["jayson", "stream-json", "uuid"].includes(p)), "no Solana-chain advisory package bundled");
check(manifest.sourceClean === true, `built from a clean source tree (${manifest.sourceChangedPaths} changed paths at build time)`);
check(source.clean, "the source tree is still clean now");
check(source.commit === manifest.sourceCommit, `checked-out commit ${source.commit} is the commit that was built`);
if (expectedCommit) check(manifest.sourceCommit === expectedCommit, `built commit is the candidate ${expectedCommit}`);
check(now.files === manifest.artifact.files && now.sha256 === manifest.artifact.sha256, `dist is unchanged since the build (${now.files} files, sha256 ${now.sha256})`);
if (expectedArtifact) check(now.sha256 === expectedArtifact, `artifact sha256 is the one you recorded (${expectedArtifact})`);
console.log(failures.length ? `BETA_ARTIFACT_NOT_VERIFIED (${failures.length} failed)` : `BETA_ARTIFACT_VERIFIED commit=${manifest.sourceCommit} sha256=${now.sha256}`);
process.exit(failures.length ? 1 : 0);
