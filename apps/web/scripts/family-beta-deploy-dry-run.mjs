#!/usr/bin/env node
// Public Family beta: proves the exact verified beta artifact passes an UNMODIFIED
// `wrangler deploy --dry-run --config dist/server/wrangler.json` (the deployment command without
// --dry-run) and that it would upload only the expected modules, assets and bindings. Deploys nothing:
// --dry-run never contacts the Cloudflare API, no credentials are passed, and metrics are disabled.
// Usage: node scripts/family-beta-deploy-dry-run.mjs [--web <apps/web of the artifact checkout>] [expected candidate SHA] [expected artifact sha256]
// --web lets a separate checkout of this (corrected) tool check an artifact whose checkout stays at
// the commit it was built from: that checkout's own verifier, dist and wrangler are used, unchanged.
import { spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { EXPECTED_IGNORED_ASSETS, ignoredAssetsFromOutput, listedModulesFromOutput, sameSortedList } from "./family-dry-run-paths.mjs";

const argv = process.argv.slice(2);
const webFlag = argv.indexOf("--web");
if (webFlag >= 0 && !argv[webFlag + 1]) {
  console.error("BETA_DRY_RUN_FAILED: --web needs the path of the artifact checkout's apps/web");
  process.exit(2);
}
const web = webFlag >= 0 ? resolve(argv[webFlag + 1] ?? "") : join(dirname(fileURLToPath(import.meta.url)), "..");
const args = webFlag >= 0 ? argv.filter((_, i) => i !== webFlag && i !== webFlag + 1) : argv;
console.log(`ARTIFACT_CHECKOUT ${web}`);
const failures = [];
const check = (ok, message) => { console.log(`${ok ? "PASS" : "FAIL"}  ${message}`); if (!ok) failures.push(message); };
const walk = dir => readdirSync(dir).flatMap(n => {
  const full = join(dir, n);
  return statSync(full).isDirectory() ? (n === ".wrangler" ? [] : walk(full)) : [full];
});
const rel = (root, f) => relative(root, f).split(sep).join("/");

function verify(label) {
  const r = spawnSync(process.execPath, [join(web, "scripts/verify-family-beta-artifact.mjs"), ...args], { cwd: web, encoding: "utf8" });
  const last = r.stdout.trim().split("\n").pop();
  check(r.status === 0, `artifact verifier ${label}: ${last}`);
}

verify("before the dry run");

const outdir = mkdtempSync(join(tmpdir(), "cresco-beta-dry-run-"));
const env = { ...process.env, WRANGLER_LOG: "debug", WRANGLER_SEND_METRICS: "false", CLOUDFLARE_API_TOKEN: "", CLOUDFLARE_ACCOUNT_ID: "", CF_API_TOKEN: "" };
const command = ["deploy", "--dry-run", "--outdir", outdir, "--config", "dist/server/wrangler.json"];
const run = spawnSync(process.execPath, [join(web, "node_modules/wrangler/bin/wrangler.js"), ...command], { cwd: web, env, encoding: "utf8" });
const output = `${run.stdout}\n${run.stderr}`.replace(/\u001b\[[0-9;]*m/g, "");
check(run.status === 0 && /--dry-run: exiting now\./.test(output), `wrangler deploy --dry-run (unmodified artifact config) exits 0 (exit ${run.status})`);
if (run.status !== 0) console.log(output.split("\n").filter(l => /ERROR|✘|Error/.test(l)).slice(0, 5).join("\n"));

// Modules wrangler would upload == every .js module of dist/server (nothing more, nothing less).
const listed = listedModulesFromOutput(output);
const serverDir = join(web, "dist/server");
const expectedModules = walk(serverDir).filter(f => f.endsWith(".js")).map(f => rel(serverDir, f));
const modTotal = /Total \((\d+) modules\)/.exec(output)?.[1];
const extra = listed.filter(m => !expectedModules.includes(m));
const missing = expectedModules.filter(m => m !== "index.js" && !listed.includes(m));
check(listed.length > 0 && extra.length === 0, `uploaded modules are all artifact files (${listed.length} listed, total line ${modTotal}; unexpected: ${extra.join(",") || "none"})`);
check(missing.length === 0, `every artifact server module is accounted for (missing: ${missing.join(",") || "none"})`);
check(!listed.some(m => /(^|\/)\.|\.map$|\.wrangler/.test(m)), "no dot-directory, .wrangler or source-map file is uploaded as a module");

// Assets wrangler would upload: every client file except those wrangler reports ignoring.
// ("Read N files" counts directory entries as well as files.)
const clientDir = join(web, "dist/client");
const clientFiles = walk(clientDir).map(f => rel(clientDir, f));
const clientDirs = new Set(clientFiles.flatMap(f => f.split("/").slice(0, -1).map((_, i, parts) => parts.slice(0, i + 1).join("/"))));
const readEntries = Number(/Read (\d+) files from the assets directory/.exec(output)?.[1] ?? -1);
check(readEntries === clientFiles.length + clientDirs.size, `wrangler read exactly the artifact's client directory (${readEntries} entries = ${clientFiles.length} files + ${clientDirs.size} directories)`);
// Wrangler prints these with the host separator ("\" on Windows); compared after normalizing to "/".
const ignored = ignoredAssetsFromOutput(output);
check(sameSortedList(ignored, EXPECTED_IGNORED_ASSETS), `wrangler ignores exactly ${EXPECTED_IGNORED_ASSETS.join(", ")} (got ${ignored.join(",") || "none"})`);
const uploadedAssets = clientFiles.filter(f => !ignored.some(i => f === i || f.startsWith(i + "/")));
check(uploadedAssets.every(f => f.startsWith("_next/static/") || ["icon.svg", "vinext-client-entry-manifest.json"].includes(f)),
  `uploaded assets (${uploadedAssets.length}) are only hashed build assets, the icon and vinext's client manifest (the Worker answers 404 for the manifest)`);

// Bindings: exactly the asset binding and the two non-secret access vars.
const bindingBlock = output.slice(output.indexOf("Your Worker has access to the following bindings"), output.indexOf("--dry-run: exiting now."));
const bindings = [...bindingBlock.matchAll(/env\.([A-Z_0-9]+)/g)].map(m => m[1]).sort();
check(JSON.stringify(bindings) === JSON.stringify(["ASSETS", "PUBLIC_RATE_LIMITER"]), `bindings are exactly ASSETS + the rate limiter (got ${bindings.join(",")})`);
check(!/Durable Object|KV Namespace|D1 Database|R2 Bucket|Queue|Service Binding|Secret|Hyperdrive|Analytics Engine|Environment Variable/i.test(bindingBlock), "no storage, service, variable or secret bindings in the upload");

// The upload bundle written by --outdir: only modules, no maps, no secrets.
const outFiles = walk(outdir).map(f => rel(outdir, f));
const outJs = outFiles.filter(f => f.endsWith(".js"));
check(outJs.length === listed.length + 1 || outJs.length === listed.length, `dry-run bundle holds the listed modules plus index.js (${outJs.length} .js files)`);
check(!outFiles.some(f => f.endsWith(".map") || /\.env|\.dev\.vars|wrangler\.json$/.test(f)), `dry-run bundle has no source maps, env files or config (${outFiles.filter(f => !f.endsWith(".js")).join(",") || "only .js"})`);
const outText = outJs.map(f => readFileSync(join(outdir, f), "utf8")).join("\n");
check(!/-----BEGIN [A-Z ]*PRIVATE KEY-----|CLOUDFLARE_API_TOKEN|_JWKS|staticJwks|sourceMappingURL=/.test(outText), "dry-run bundle has no key material, token names, static-JWKS path or map references");
const sizes = /Total Upload: ([^\n]+)/.exec(output)?.[1];
console.log(`DRY_RUN_UPLOAD ${sizes ?? "unknown"}; modules=${listed.length}; assets=${uploadedAssets.length}`);
rmSync(outdir, { recursive: true, force: true });

verify("after the dry run");
console.log(failures.length ? `BETA_DRY_RUN_FAILED (${failures.length})` : "BETA_DRY_RUN_PASSED (nothing deployed)");
process.exit(failures.length ? 1 : 0);
