#!/usr/bin/env node
// Public Family beta LOCAL review harness (not a deployment, not hosted evidence). Runs the exact
// beta artifact (dist/server/wrangler.json, unmodified) under local wrangler/workerd twice:
//   127.0.0.1:3100  as a visitor reaches it locally (loopback: not rate limited).
//   127.0.0.1:3201  hosted simulation: the Worker sees https://cresco-family-beta.example.workers.dev
//                   (wrangler --local-upstream), so the rate limiter, HSTS and HTTPS-only headers apply.
// Usage: node scripts/serve-family-beta-review.mjs   (Ctrl+C to stop)
import { spawn } from "node:child_process";
import { existsSync, rmSync } from "node:fs";
import http from "node:http";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const web = join(dirname(fileURLToPath(import.meta.url)), "..");
if (!existsSync(join(web, "dist/FAMILY_BETA_MANIFEST.json"))) {
  console.error('BETA_REVIEW_BLOCKED: run "npm run build:family-beta" first');
  process.exit(1);
}
const instances = [
  { name: "local", port: 3100, args: [] },
  { name: "hosted", port: 3201, args: ["--local-upstream", "cresco-family-beta.example.workers.dev", "--upstream-protocol", "https"] },
];
const children = instances.map((w, i) => {
  const persist = join(tmpdir(), `cresco-family-beta-review-${w.name}`);
  rmSync(persist, { recursive: true, force: true });
  const child = spawn(process.execPath, [join(web, "node_modules/wrangler/bin/wrangler.js"), "dev", "--config", "dist/server/wrangler.json",
    "--ip", "127.0.0.1", "--port", String(w.port), "--inspector-port", String(9411 + i), "--persist-to", persist, "--local",
    "--show-interactive-dev-session=false", ...w.args], { cwd: web, stdio: ["ignore", i === 0 ? "inherit" : "ignore", "inherit"], env: { ...process.env, WRANGLER_SEND_METRICS: "false" } });
  child.on("exit", code => { console.error(`wrangler (${w.name}) exited (${code})`); process.exit(code ?? 1); });
  return child;
});
const up = port => new Promise(resolve => {
  const q = http.get({ host: "127.0.0.1", port, path: "/beta" }, r => { r.resume(); resolve(r.statusCode === 200); });
  q.on("error", () => resolve(false));
});
for (const w of instances) while (!(await up(w.port))) await new Promise(r => setTimeout(r, 500));
console.log("BETA_REVIEW_READY local http://127.0.0.1:3100 hosted-simulation http://127.0.0.1:3201");
for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => { for (const c of children) c.kill(); process.exit(0); });
setInterval(() => {}, 1 << 30);
