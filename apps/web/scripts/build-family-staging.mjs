#!/usr/bin/env node
// F16 private staging build (NOT a deployment). The supervised pilot configuration (public demo,
// no backend, hypothetical prices only, no chart, outside links as text) built from the pruned
// Family-only app tree (src/family-staging/app) into the separate, access-gated Worker
// "cresco-family-staging" (wrangler.family-staging.jsonc). The pilot and canonical builds are
// unchanged. assert-family-staging-build.mjs then checks isolation and writes the manifest.
// Works the same on Windows and Linux.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const web = resolve(dirname(fileURLToPath(import.meta.url)), "..");
if (process.env.NEXT_PUBLIC_CRESCO_API_URL) {
  console.error("FAMILY_STAGING_BUILD_BLOCKED: unset NEXT_PUBLIC_CRESCO_API_URL before building");
  process.exit(1);
}
const env = {
  ...process.env,
  CRESCO_FAMILY_BUILD: "1",
  CRESCO_FAMILY_PUBLIC_DEMO: "1",
  NEXT_PUBLIC_CRESCO_FAMILY_PILOT: "1",
  CRESCO_FAMILY_STAGING: "1",
  NEXT_PUBLIC_CRESCO_API_URL: "",
};
// Clean build: nothing from an earlier canonical or pilot build may survive in dist.
rmSync(join(web, "dist"), { recursive: true, force: true });
execFileSync(process.execPath, [join(web, "node_modules/vite/bin/vite.js"), "build"], { cwd: web, env, stdio: "inherit" });
// Framework exception (vinext 1.0.1 + rolldown): in this build the bundler emits the Worker body as
// dist/server/_next/static/worker-entry-*.js behind a one-line dist/server/index.js, but vinext writes
// three generated, import-free data modules it references by "./" path (vinext-client-assets.js,
// __vinext_cacheability_manifest.js, __vinext_pregenerated_concrete_paths.js) only next to index.js.
// For each such missing module add a two-line re-export of the root file (no copied data). The
// assert step then checks that every relative import in the server output resolves.
const serverDir = join(web, "dist/server");
const walkJs = dir => readdirSync(dir, { withFileTypes: true }).flatMap(d => d.isDirectory() ? (d.name === ".wrangler" ? [] : walkJs(join(dir, d.name))) : d.name.endsWith(".js") ? [join(dir, d.name)] : []);
for (const file of walkJs(serverDir)) {
  for (const m of readFileSync(file, "utf8").matchAll(/(?:from ?|import ?\(?)["`]\.\/((?:__vinext_[a-z_]+|vinext-client-assets)\.js)["`]/g)) {
    const target = join(dirname(file), m[1]);
    const rootModule = join(serverDir, m[1]);
    if (existsSync(target) || !existsSync(rootModule) || dirname(file) === serverDir) continue;
    const rootText = readFileSync(rootModule, "utf8");
    if (/\b(import|from)\b\s*["`(]/.test(rootText)) throw new Error(`STAGING_BUILD_BLOCKED: ${m[1]} is not import-free`);
    const spec = relative(dirname(file), rootModule).split(sep).join("/");
    // Side-effect-only modules (no default export) are re-imported; data modules are re-exported.
    writeFileSync(target, /\bexport\s+default\b/.test(rootText) ? `export { default } from "${spec}";\n` : `import "${spec}";\n`);
    console.log(`STAGING_FRAMEWORK_SHIM ${target.slice(web.length + 1)} -> ${spec}`);
  }
}
execFileSync(process.execPath, [join(web, "scripts/assert-family-staging-build.mjs")], { cwd: web, env, stdio: "inherit" });
console.log("CRESCO_FAMILY_STAGING_BUILD=1 (Family-only tree, access-gated Worker, not deployed)");
