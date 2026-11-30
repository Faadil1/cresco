#!/usr/bin/env node
// F16: checks the private staging artifact (dist/client + dist/server) is genuinely Family-only,
// sealed and free of the Solana-chain advisory packages, then writes dist/FAMILY_STAGING_MANIFEST.json.
// Read-only apart from deleting source maps (after inventorying them) and writing the manifest.
// Exit 0 only if every check passes. Pure Node; no network.
import { existsSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { artifactDigest, gitIdentity } from "./family-pilot-artifact.mjs";

const web = join(dirname(fileURLToPath(import.meta.url)), "..");
export const STAGING_MANIFEST = "dist/FAMILY_STAGING_MANIFEST.json";
const rel = p => relative(web, p).split(sep).join("/");
const walk = dir => readdirSync(dir).flatMap(name => {
  if (name === ".wrangler") return [];
  const full = join(dir, name);
  return statSync(full).isDirectory() ? walk(full) : [full];
});
const failures = [];
const check = (ok, message) => { console.log(`${ok ? "PASS" : "FAIL"}  ${message}`); if (!ok) failures.push(message); };
const roots = ["dist/client", "dist/server"].map(p => join(web, p));
for (const root of roots) if (!existsSync(root)) { console.error(`FAMILY_STAGING_BUILD_BLOCKED: ${rel(root)} missing`); process.exit(1); }

// 1. Worker configuration: a new, sealed Worker with no bindings and fail-closed access vars.
const config = JSON.parse(readFileSync(join(web, "dist/server/wrangler.json"), "utf8"));
check(config.name === "cresco-family-staging", `Worker name is the new dedicated "cresco-family-staging" (got ${config.name})`);
check(!["cresco", "cresco-family-web", "cresco-family-api", "cresco-api-stocklana"].includes(config.name), "Worker name is none of the existing Workers");
check(config.workers_dev === false && config.preview_urls === false, "workers.dev and preview URLs are disabled");
check(!config.route && !(config.routes?.length) && !config.custom_domains?.length, "no routes or custom domains in the artifact");
check(config.assets?.run_worker_first === true, "every request, static assets included, runs the Worker (access gate) first");
const bindingKeys = ["durable_objects", "kv_namespaces", "r2_buckets", "d1_databases", "services", "queues", "hyperdrive", "vectorize", "analytics_engine_datasets", "secrets_store_secrets", "dispatch_namespaces", "workflows", "mtls_certificates"];
const bound = bindingKeys.filter(k => {
  const v = config[k];
  if (!v) return false;
  if (Array.isArray(v)) return v.length > 0;
  if (typeof v === "object") return Object.values(v).some(x => (Array.isArray(x) ? x.length : x && Object.keys(x).length));
  return false;
});
check(bound.length === 0, `no storage, service or production bindings (found: ${bound.join(",") || "none"})`);
check(config.observability?.enabled === false, "Workers Logs/observability off (no new logging of cofounder requests)");
const vars = config.vars ?? {};
check(Object.keys(vars).sort().join(",") === "CRESCO_ACCESS_AUD,CRESCO_ACCESS_TEAM_DOMAIN", `only the two access vars are declared (got ${Object.keys(vars).join(",")})`);
check(vars.CRESCO_ACCESS_TEAM_DOMAIN === "" && vars.CRESCO_ACCESS_AUD === "", "access vars are empty in the repository artifact (deploy without review = 503 for everyone)");
check(!Object.keys(vars).some(k => /JWK|KEY|CERT/i.test(k)) && !("CRESCO_STAGING_ALLOWED_EMAIL_SHA256" in vars), "no key-material variable and no allowlist in the artifact");
check(config.upload_source_maps === false, "upload_source_maps is false (the artifact ships no source maps; wrangler deploy must not look for them)");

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
  /^src\/proxy\.ts$/,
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
let scanned = 0, pilotMarker = false;
const files = roots.flatMap(walk);
for (const file of files) {
  if (binary.test(file) || file.endsWith(".assetsignore")) continue;
  const text = readFileSync(file, "utf8");
  scanned++;
  if (text.includes("Charts are turned off in this supervised session")) pilotMarker = true;
  for (const [re, label] of MARKERS) if (re.test(text)) (markerHits[label] ??= []).push(rel(file));
}
const leftoverMaps = files.filter(f => f.endsWith(".map"));
const leftoverRefs = files.filter(f => /\.(m?js|css)$/.test(f) && /sourceMappingURL=/.test(readFileSync(f, "utf8").slice(-300)));
check(leftoverMaps.length === 0 && leftoverRefs.length === 0, `no source maps and no trailing sourceMappingURL references (${mapRefsStripped} stripped; left: ${[...leftoverMaps, ...leftoverRefs].map(rel).join(",") || "none"})`);
// P0: the deployable Worker has no static/configured key path. Its only key source is the team's certs URL.
const serverText = walk(join(web, "dist/server")).filter(f => f.endsWith(".js")).map(f => readFileSync(f, "utf8")).join("\n");
check(!/_JWKS|JWKS_JSON|staticJwks/.test(serverText), "the Worker bundle contains no static-JWKS variable or code path");
check((serverText.match(/\/cdn-cgi\/access\/certs/g) ?? []).length === 1, "the Worker bundle names exactly one key source (<team origin>/cdn-cgi/access/certs)");
check(serverText.includes("private, no-store") && !/private, max-age=31536000, immutable/.test(serverText), "protected responses, assets included, are private, no-store");
for (const [, label] of MARKERS) check(!markerHits[label], `no ${label} in ${scanned} text files${markerHits[label] ? ": " + markerHits[label].join(", ") : ""}`);
check(pilotMarker, "pilot wording present (hypothetical prices, charts off)");
check(!files.some(f => /(^|[\\/])\.env|\.dev\.vars$/.test(f)), "no .env or .dev.vars file in the artifact");

// 4. Server route table: exactly the Family routes.
const EXPECTED_ROUTES = [
  "/", "/try", "/try/decision", "/try/explore", "/try/explore/:id", "/try/explore/real", "/try/explore/real/:company/:step",
  "/try/goal", "/try/goal/interests", "/try/goal/ready", "/try/home", "/try/lab", "/try/learn", "/try/learn/:id", "/try/outcome",
  "/try/parent", "/try/parent/key", "/try/parent/learn", "/try/parent/request", "/try/portfolio", "/try/portfolio/companies",
  "/try/portfolio/paper", "/try/profile", "/try/together",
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
  console.error(`FAMILY_STAGING_BUILD_BLOCKED (${failures.length} failed)`);
  process.exit(1);
}
const source = gitIdentity(web);
const artifact = artifactDigest(web);
const manifest = {
  kind: "cresco-family-staging-artifact",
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
writeFileSync(join(web, STAGING_MANIFEST), JSON.stringify(manifest, null, 2) + "\n");
console.log(`STAGING_ARTIFACT commit=${source.commit} clean=${source.clean} files=${artifact.files} sha256=${artifact.sha256}`);
if (!source.clean) console.warn("STAGING_ARTIFACT_WARNING: the source tree has uncommitted changes; this artifact is NOT the candidate SHA.");
