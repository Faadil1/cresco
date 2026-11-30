#!/usr/bin/env node
// Public Family beta: checks the beta artifact (dist/client + dist/server) is genuinely Family-only,
// public by design but bounded (rate limit, CPU cap, no storage), free of the Solana-chain advisory
// packages, and writes dist/FAMILY_BETA_MANIFEST.json. Derived from assert-family-staging-build.mjs
// (which is unchanged); differences are the Worker identity, bindings and the beta disclosure.
// Read-only apart from deleting source maps (after inventorying them) and writing the manifest.
import { existsSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { artifactDigest, gitIdentity } from "./family-pilot-artifact.mjs";

const web = join(dirname(fileURLToPath(import.meta.url)), "..");
export const BETA_MANIFEST = "dist/FAMILY_BETA_MANIFEST.json";
const rel = p => relative(web, p).split(sep).join("/");
const walk = dir => readdirSync(dir).flatMap(name => {
  if (name === ".wrangler") return [];
  const full = join(dir, name);
  return statSync(full).isDirectory() ? walk(full) : [full];
});
const failures = [];
const check = (ok, message) => { console.log(`${ok ? "PASS" : "FAIL"}  ${message}`); if (!ok) failures.push(message); };
const roots = ["dist/client", "dist/server"].map(p => join(web, p));
for (const root of roots) if (!existsSync(root)) { console.error(`FAMILY_BETA_BUILD_BLOCKED: ${rel(root)} missing`); process.exit(1); }

// 1. Worker configuration: a new public Worker, workers.dev only, bounded, no storage.
const config = JSON.parse(readFileSync(join(web, "dist/server/wrangler.json"), "utf8"));
check(config.name === "cresco-family-beta", `Worker name is the new dedicated "cresco-family-beta" (got ${config.name})`);
check(!["cresco", "cresco-family-web", "cresco-family-api", "cresco-api-stocklana", "cresco-family-staging"].includes(config.name), "Worker name is none of the existing or proposed Workers");
check(config.workers_dev === true && config.preview_urls === false, "served only on workers.dev; preview URLs disabled");
check(!config.route && !(config.routes?.length) && !config.custom_domains?.length, "no routes or custom domains in the artifact");
check(JSON.stringify(config.assets?.run_worker_first) === JSON.stringify(["/*", "!/_next/static/*", "!/icon.svg"]), "only hashed build assets and the icon bypass the Worker; every other path runs it");
const bindingKeys = ["durable_objects", "kv_namespaces", "r2_buckets", "d1_databases", "services", "queues", "hyperdrive", "vectorize", "analytics_engine_datasets", "secrets_store_secrets", "dispatch_namespaces", "workflows", "mtls_certificates"];
const bound = bindingKeys.filter(k => {
  const v = config[k];
  if (!v) return false;
  if (Array.isArray(v)) return v.length > 0;
  if (typeof v === "object") return Object.values(v).some(x => (Array.isArray(x) ? x.length : x && Object.keys(x).length));
  return false;
});
check(bound.length === 0, `no storage, service or production bindings (found: ${bound.join(",") || "none"})`);
const rl = config.ratelimits ?? [];
check(rl.length === 1 && rl[0].name === "PUBLIC_RATE_LIMITER" && rl[0].simple?.period === 60 && rl[0].simple?.limit > 0 && rl[0].simple?.limit <= 300, `exactly one rate limiter, <= 300 requests per 60 s per client (got ${JSON.stringify(rl)})`);
check(Number(config.limits?.cpu_ms) > 0 && Number(config.limits?.cpu_ms) <= 100, `CPU per request capped at <= 100 ms (got ${config.limits?.cpu_ms})`);
check(config.observability?.enabled === false, "Workers Logs/observability off (no request logs of public visitors)");
check(Object.keys(config.vars ?? {}).length === 0, "no variables (nothing to configure, nothing secret)");
check(config.upload_source_maps === false, "upload_source_maps is false (the artifact ships no source maps)");

// 2. Transitive inventory from source maps (before removing them): which source files and
//    packages were actually bundled into the client and server outputs.
const sources = new Set();
let maps = 0;
for (const root of roots) for (const file of walk(root)) if (file.endsWith(".map")) {
  maps++;
  try {
    for (const s of JSON.parse(readFileSync(file, "utf8")).sources ?? []) sources.add(s.replace(/\\/g, "/").replace(/^(\.\.\/)+/, ""));
  } catch { /* unreadable map: counted, not inventoried */ }
  rmSync(file);
}
// Remove the now-dangling sourceMappingURL comments so nothing (wrangler, browsers) looks for maps.
let mapRefsStripped = 0;
for (const root of roots) for (const file of walk(root)) if (/\.(m?js|css)$/.test(file)) {
  const text = readFileSync(file, "utf8");
  const next = text.replace(/\n?(?:\/\/[#@] sourceMappingURL=[^\n]*|\/\*# sourceMappingURL=[^*]*\*\/)\s*$/, "\n");
  if (next !== text) { writeFileSync(file, next); mapRefsStripped++; }
}
const packages = new Set();
const appSources = new Set();
for (const s of sources) {
  const m = /node_modules\/((?:@[^/]+\/)?[^/]+)/.exec(s);
  if (m) packages.add(m[1]);
  else if (/(^|\/)src\//.test(s)) appSources.add(s.slice(s.search(/(^|\/)src\//)).replace(/^\//, ""));
}
const ADVISORY_PACKAGES = ["@solana/web3.js", "jayson", "stream-json", "uuid"];
const FORBIDDEN_PACKAGES = [...ADVISORY_PACKAGES, "rpc-websockets", "bs58", "borsh", "@coral-xyz/anchor", "@orca-so/whirlpools-sdk", "@orca-so/common-sdk", "@pythnetwork/pyth-lazer-solana-sdk", "@solana/spl-token", "bn.js", "@noble/curves", "@modelcontextprotocol/sdk"];
check(sources.size > 0 && packages.size > 0, `source maps inventoried (${maps} maps, ${appSources.size} app sources, ${packages.size} packages)`);
const badPackages = [...packages].filter(p => FORBIDDEN_PACKAGES.includes(p) || p.startsWith("@solana/"));
check(badPackages.length === 0, `no Solana-chain / advisory / canonical-backend package bundled (found: ${badPackages.join(",") || "none"})`);
const FORBIDDEN_SOURCES = [
  /^src\/app\/worlds-fair\//, /^src\/app\/\(child\)\//, /^src\/app\/parent\//, /^src\/app\/invest\//, /^src\/app\/lesson\//,
  /^src\/app\/onboarding\//, /^src\/app\/start\//, /^src\/app\/how-it-works\//, /^src\/app\/family-practice\//, /^src\/app\/page\.tsx$/,
  /^src\/app\/layout\.tsx$/, /^src\/app\/manifest\.ts$/, /^src\/services\//, /^src\/state\//, /^src\/hooks\/data\.ts$/,
  /^src\/components\/(shell|site-header|family-workspace-entry|family-practice-lab|onboarding|finance|learning|proof|mode)\.tsx$/,
  /^src\/proxy\.ts$/, /^src\/family-staging\/(app\/|worker\.ts)/,
];
const badSources = [...appSources].filter(s => FORBIDDEN_SOURCES.some(r => r.test(s)));
check(badSources.length === 0, `no canonical route, store, backend client or World's Fair source bundled (found: ${badSources.join(",") || "none"})`);

// 3. Text scan of every remaining file.
const binary = /\.(woff2?|png|jpe?g|gif|webp|ico|sqlite(-wal|-shm)?)$/i;
const MARKERS = [
  [/tradingview/i, "TradingView"], [/PublicKey|Keypair|sendAndConfirm|rpc-websockets|jayson|stream-json/, "Solana web3 internals"],
  [/worlds-fair|World['’]s Fair|Worlds Fair|desk-ui/i, "World's Fair"], [/cresco-backend|stocklana|keys-api|faadil-casecraft|cresco-family-api/i, "canonical backend/hosts"],
  [/whirlpool|pyth-lazer|coral-xyz|spl-token/i, "Solana programs/SDKs"], [/api\.marketstack\.com|access_key=|data\.sec\.gov|efts\.sec\.gov|NEXT_PUBLIC_CRESCO_API_URL/i, "market data API endpoints / API config"],
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----|CLOUDFLARE_API_TOKEN|CF_API_TOKEN|\.dev\.vars/, "secrets"],
];
const markerHits = {};
let scanned = 0, pilotMarker = false, betaNotice = false, betaDisclosure = false;
const files = roots.flatMap(walk);
for (const file of files) {
  if (binary.test(file) || file.endsWith(".assetsignore")) continue;
  const text = readFileSync(file, "utf8");
  scanned++;
  if (text.includes("Charts are turned off in this supervised session")) pilotMarker = true;
  if (text.includes("The Parent view is simulated, not a real") && text.includes("Public beta")) betaNotice = true;
  if (text.includes("Parent controls are simulated")) betaDisclosure = true;
  for (const [re, label] of MARKERS) if (re.test(text)) (markerHits[label] ??= []).push(rel(file));
}
const leftoverMaps = files.filter(f => f.endsWith(".map"));
const leftoverRefs = files.filter(f => /\.(m?js|css)$/.test(f) && /sourceMappingURL=/.test(readFileSync(f, "utf8").slice(-300)));
check(leftoverMaps.length === 0 && leftoverRefs.length === 0, `no source maps and no trailing sourceMappingURL references (${mapRefsStripped} stripped; left: ${[...leftoverMaps, ...leftoverRefs].map(rel).join(",") || "none"})`);
// The public Worker has no access gate and makes no outbound request of its own.
const serverText = walk(join(web, "dist/server")).filter(f => f.endsWith(".js")).map(f => readFileSync(f, "utf8")).join("\n");
check(!/cdn-cgi\/access|STAGING_ACCESS_NOT_CONFIGURED|CRESCO_STAGING_ALLOWED/.test(serverText), "the public Worker contains no access-gate code or key fetch");
check(serverText.includes("PUBLIC_RATE_LIMITER") && serverText.includes("Too many requests"), "the rate limit is wired into the Worker");
check(serverText.includes("private, no-store") && serverText.includes("frame-ancestors 'none'"), "F16 hardening headers are applied by the Worker");
check(betaNotice && betaDisclosure, "beta, simulation and simulated-parent disclosures are present");
for (const [, label] of MARKERS) check(!markerHits[label], `no ${label} in ${scanned} text files${markerHits[label] ? ": " + markerHits[label].join(", ") : ""}`);
check(pilotMarker, "pilot wording present (hypothetical prices, charts off)");
const headersFile = existsSync(join(web, "dist/client/_headers")) ? readFileSync(join(web, "dist/client/_headers"), "utf8") : "";
check(/\/_next\/static\/\*[\s\S]*X-Content-Type-Options: nosniff[\s\S]*X-Frame-Options: DENY/.test(headersFile) && /\/icon\.svg[\s\S]*Content-Security-Policy: default-src 'none'/.test(headersFile), "platform-served assets get the beta security headers (_headers)");
check(!files.some(f => /(^|[\\/])\.env|\.dev\.vars$/.test(f)), "no .env or .dev.vars file in the artifact");

// 4. Server route table: exactly the Family routes.
const EXPECTED_ROUTES = [
  "/", "/try", "/try/decision", "/try/explore", "/try/explore/:id", "/try/explore/real", "/try/explore/real/:company/:step",
  "/try/goal", "/try/goal/interests", "/try/goal/ready", "/try/home", "/try/lab", "/try/learn", "/try/learn/:id", "/try/outcome",
  "/try/parent", "/try/parent/key", "/try/parent/learn", "/try/parent/request", "/try/portfolio", "/try/portfolio/companies",
  "/try/portfolio/paper", "/try/profile", "/try/together", "/beta",
].sort();
const routes = new Set();
for (const file of walk(join(web, "dist/server"))) {
  if (!file.endsWith(".js")) continue;
  for (const m of readFileSync(file, "utf8").matchAll(/pattern:[`"](\/[^`"]*)[`"]/g)) routes.add(m[1]);
}
const routeList = [...routes].sort();
check(JSON.stringify(routeList) === JSON.stringify(EXPECTED_ROUTES), `server route table is exactly the ${EXPECTED_ROUTES.length} Family routes (got ${routeList.length}: ${routeList.filter(r => !EXPECTED_ROUTES.includes(r)).join(",") || "no extras"})`);

// 4b. Every relative import in the server output resolves to a file in the artifact (the Worker
//     cannot load anything from node_modules or the network at runtime).
const unresolved = [];
const bareImports = new Set();
for (const file of walk(join(web, "dist/server"))) {
  if (!file.endsWith(".js")) continue;
  const text = readFileSync(file, "utf8");
  for (const m of text.matchAll(/(?:\bfrom ?|\bimport ?\(?)["`]([^"`$]+)["`]/g)) {
    const spec = m[1];
    if (spec.startsWith(".")) { if (!existsSync(join(dirname(file), spec))) unresolved.push(`${rel(file)} -> ${spec}`); }
    else if (/^(?:node:|cloudflare:|@[a-z0-9-]+\/[a-z0-9._-]+|[a-z][a-z0-9_-]*(?:[./][a-z0-9_-]+)*$)/.test(spec) && spec !== "use server") bareImports.add(spec);
  }
}
check(unresolved.length === 0, `every relative server import resolves (${unresolved.join("; ") || "none missing"})`);
const allowedBare = [...bareImports].filter(s => !/^(node:[a-z_/]+|cloudflare:workers)$/.test(s));
check(allowedBare.length === 0, `server output imports only node: built-ins and cloudflare:workers (others: ${allowedBare.join(",") || "none"})`);

// 5. Client output: only hashed build assets plus the icon and vinext's own manifests.
const clientFiles = walk(join(web, "dist/client")).map(f => rel(f).slice("dist/client/".length));
const unexpectedClient = clientFiles.filter(f => !/^_next\/static\//.test(f) && !["icon.svg", "_headers", "vinext-client-entry-manifest.json", ".assetsignore", ".vite/manifest.json"].includes(f));
check(unexpectedClient.length === 0, `client output holds only build assets (unexpected: ${unexpectedClient.join(",") || "none"})`);
const assetsIgnore = existsSync(join(web, "dist/client/.assetsignore")) ? readFileSync(join(web, "dist/client/.assetsignore"), "utf8").split(/\r?\n/) : [];
check([".vite", ".dev.vars", "wrangler.json"].every(x => assetsIgnore.includes(x)), "wrangler will not upload .vite, .dev.vars or wrangler.json as assets (.assetsignore)");

if (failures.length) {
  console.error(`FAMILY_BETA_BUILD_BLOCKED (${failures.length} failed)`);
  process.exit(1);
}
const source = gitIdentity(web);
const artifact = artifactDigest(web);
const manifest = {
  kind: "cresco-family-beta-artifact",
  worker: config.name,
  sourceCommit: source.commit,
  sourceClean: source.clean,
  sourceChangedPaths: source.changedPaths,
  builtAt: new Date().toISOString(),
  node: process.version,
  platform: process.platform,
  scan: { files: scanned, sourceMapsInventoriedAndRemoved: maps, sourceMapReferencesStripped: mapRefsStripped, tradingviewHits: 0, pilotMarker },
  routes: routeList,
  serverBareImports: [...bareImports].sort(),
  bundledPackages: [...packages].sort(),
  bundledAppSources: [...appSources].sort(),
  excludedAdvisoryPackages: ADVISORY_PACKAGES,
  artifact,
};
writeFileSync(join(web, BETA_MANIFEST), JSON.stringify(manifest, null, 2) + "\n");
console.log(`BETA_ARTIFACT commit=${source.commit} clean=${source.clean} files=${artifact.files} sha256=${artifact.sha256}`);
if (!source.clean) console.warn("BETA_ARTIFACT_WARNING: the source tree has uncommitted changes; this artifact is NOT the candidate SHA.");
