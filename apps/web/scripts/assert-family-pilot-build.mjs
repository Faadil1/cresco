#!/usr/bin/env node
// Supervised pilot build check (Windows validation follow-up). Fails the build unless:
//  - no file in dist/client or dist/server mentions TradingView, in any letter case
//    (the scan matches the owner's case-insensitive PowerShell Select-String check);
//  - the pilot-only wording is present, so this really is the pilot build.
// Source maps are removed from the pilot output first: they are debugging aids that embed
// whole original source files (including normal-build code), and are not needed to run a
// local supervised session. Normal builds are not touched by this script.
import { readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { MANIFEST, artifactDigest, gitIdentity } from "./family-pilot-artifact.mjs";

const web = join(dirname(fileURLToPath(import.meta.url)), "..");
const roots = ["dist/client", "dist/server"].map(p => join(web, p));
const walk = dir => readdirSync(dir).flatMap(name => {
  const full = join(dir, name);
  return statSync(full).isDirectory() ? walk(full) : [full];
});
const binary = /\.(woff2?|png|jpe?g|gif|webp|ico|sqlite(-wal|-shm)?)$/i;

let removedMaps = 0;
for (const root of roots) for (const file of walk(root)) if (file.endsWith(".map")) { rmSync(file); removedMaps++; }

const hits = [];
let scanned = 0, marker = false;
for (const root of roots) {
  for (const file of walk(root)) {
    if (binary.test(file)) continue;
    const text = readFileSync(file, "utf8");
    scanned++;
    if (/tradingview/i.test(text)) hits.push(file.slice(web.length + 1));
    if (text.includes("Charts are turned off in this supervised session")) marker = true;
  }
}
console.log(`PILOT_BUNDLE_SCAN files=${scanned} sourceMapsRemoved=${removedMaps} tradingviewHits=${hits.length} pilotMarker=${marker}`);
if (hits.length) {
  console.error("PILOT_BUILD_BLOCKED: TradingView found (case-insensitive) in:\n  " + hits.join("\n  "));
  process.exit(1);
}
if (!marker) {
  console.error("PILOT_BUILD_BLOCKED: pilot wording not found; this is not the supervised pilot build.");
  process.exit(1);
}

// R6: identify this exact artifact, so the machine that serves the session can prove
// it is serving what was built and scanned here (scripts/verify-family-pilot-artifact.mjs).
const source = gitIdentity(web);
const artifact = artifactDigest(web);
const manifest = {
  kind: "cresco-family-pilot-artifact",
  sourceCommit: source.commit,
  sourceClean: source.clean,
  sourceChangedPaths: source.changedPaths,
  builtAt: new Date().toISOString(),
  node: process.version,
  platform: process.platform,
  scan: { files: scanned, sourceMapsRemoved: removedMaps, tradingviewHits: hits.length, pilotMarker: marker },
  artifact,
};
writeFileSync(join(web, MANIFEST), JSON.stringify(manifest, null, 2) + "\n");
console.log(`PILOT_ARTIFACT commit=${source.commit} clean=${source.clean} files=${artifact.files} sha256=${artifact.sha256}`);
if (!source.clean) console.warn("PILOT_ARTIFACT_WARNING: the source tree has uncommitted changes; this artifact is NOT the candidate SHA.");
