#!/usr/bin/env node
// R6: before a supervised session, prove the artifact about to be served is the one the
// pilot build produced and scanned, from a clean checkout of the candidate commit.
// Usage: node scripts/verify-family-pilot-artifact.mjs [expected candidate SHA] [expected artifact sha256]
// Read-only: it changes nothing, starts nothing and uses no network. Exit 0 only if all checks pass.
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { MANIFEST, artifactDigest, gitIdentity } from "./family-pilot-artifact.mjs";

const web = join(dirname(fileURLToPath(import.meta.url)), "..");
const [expectedCommit, expectedArtifact] = process.argv.slice(2);
const failures = [];
const check = (ok, message) => { console.log(`${ok ? "PASS" : "FAIL"}  ${message}`); if (!ok) failures.push(message); };

const path = join(web, MANIFEST);
if (!existsSync(path)) {
  console.log(`FAIL  ${MANIFEST} is missing: run "npm run build:family-pilot" first`);
  process.exit(1);
}
const manifest = JSON.parse(readFileSync(path, "utf8"));
const source = gitIdentity(web);
const now = artifactDigest(web);

check(manifest.kind === "cresco-family-pilot-artifact", "manifest is a Cresco Family pilot manifest");
check(manifest.scan?.tradingviewHits === 0 && manifest.scan?.pilotMarker === true, "the build's own scan passed (0 TradingView, pilot wording present)");
check(manifest.sourceClean === true, `built from a clean source tree (${manifest.sourceChangedPaths} changed paths at build time)`);
check(source.clean, "the source tree is still clean now");
check(source.commit === manifest.sourceCommit, `checked-out commit ${source.commit} is the commit that was built`);
if (expectedCommit) check(manifest.sourceCommit === expectedCommit, `built commit is the candidate ${expectedCommit}`);
check(now.files === manifest.artifact.files && now.sha256 === manifest.artifact.sha256,
  `dist is unchanged since the build (${now.files} files, sha256 ${now.sha256})`);
if (expectedArtifact) check(now.sha256 === expectedArtifact, `artifact sha256 is the one you recorded (${expectedArtifact})`);

console.log(failures.length ? `PILOT_ARTIFACT_NOT_VERIFIED (${failures.length} failed)` : `PILOT_ARTIFACT_VERIFIED commit=${manifest.sourceCommit} sha256=${now.sha256}`);
process.exit(failures.length ? 1 : 0);
