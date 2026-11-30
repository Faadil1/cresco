#!/usr/bin/env node
// F16 LOCAL review harness for the private staging artifact. Not a deployment and not hosted
// security evidence: it reproduces, on 127.0.0.1 only, what Cloudflare Access will do in front of
// the staging Worker, so the exact built artifact can be exercised by browser and adversarial tests.
//
//   127.0.0.1:3101  the staging Worker itself (wrangler dev on dist/server/wrangler.json). Anything
//                   that reaches it without an Access assertion (an "anonymous" or bypass route:
//                   workers.dev, preview URL, direct origin) must be denied by the Worker's own gate.
//   127.0.0.1:3100  a SIMULATED Access edge: forwards to :3101 and adds a Cf-Access-Jwt-Assertion
//                   signed with a throw-away RSA key generated for this run, for a fictional approved
//                   adult cofounder identity (an address under the reserved .invalid domain).
//
// The throw-away public key is given to the Worker as CRESCO_ACCESS_JWKS (local review only; the
// hosted preflight refuses it). Run state for adversarial tests (private test key, AUD, team,
// identities) is written outside dist/ so the artifact hash is unchanged.
// Usage: node scripts/serve-family-staging-review.mjs   (Ctrl+C to stop)
import { spawn } from "node:child_process";
import { createHash, generateKeyPairSync, randomBytes, createSign } from "node:crypto";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import http from "node:http";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const web = join(dirname(fileURLToPath(import.meta.url)), "..");
const EDGE_PORT = Number(process.env.STAGING_EDGE_PORT || 3100);
const WORKER_PORT = Number(process.env.STAGING_WORKER_PORT || 3101);
export const STATE_DIR = join(tmpdir(), "cresco-family-staging-review");
export const STATE_FILE = join(STATE_DIR, "state.json");

if (!existsSync(join(web, "dist/FAMILY_STAGING_MANIFEST.json"))) {
  console.error('STAGING_REVIEW_BLOCKED: run "npm run build:family-staging" first');
  process.exit(1);
}

const TEAM = "review-team.cloudflareaccess.com";
const AUD = randomBytes(32).toString("hex");
const KID = "review-" + randomBytes(6).toString("hex");
const APPROVED = "approved-cofounder@review.invalid";
const UNAPPROVED = "someone-else@review.invalid";
const { publicKey, privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const jwk = { ...publicKey.export({ format: "jwk" }), kid: KID, alg: "RS256", use: "sig" };
const sha = s => createHash("sha256").update(s).digest("hex");

const b64u = buf => Buffer.from(buf).toString("base64url");
export function signAccessToken(claims, { key = privateKey, kid = KID, alg = "RS256" } = {}) {
  const head = b64u(JSON.stringify({ alg, kid, typ: "JWT" }));
  const body = b64u(JSON.stringify(claims));
  const signature = createSign("RSA-SHA256").update(`${head}.${body}`).sign(key);
  return `${head}.${body}.${b64u(signature)}`;
}
const approvedToken = () => {
  const now = Math.floor(Date.now() / 1000);
  return signAccessToken({ aud: [AUD], email: APPROVED, iss: `https://${TEAM}`, iat: now, nbf: now, exp: now + 3600, type: "app", sub: "review-subject" });
};

mkdirSync(STATE_DIR, { recursive: true });
const envFile = join(STATE_DIR, "worker.env");
writeFileSync(envFile, [
  `CRESCO_ACCESS_TEAM_DOMAIN=${TEAM}`,
  `CRESCO_ACCESS_AUD=${AUD}`,
  `CRESCO_STAGING_ALLOWED_EMAIL_SHA256=${sha(APPROVED)}`,
  `CRESCO_ACCESS_JWKS='${JSON.stringify({ keys: [jwk] })}'`,
].join("\n") + "\n");
writeFileSync(STATE_FILE, JSON.stringify({
  team: TEAM, aud: AUD, kid: KID, approved: APPROVED, unapproved: UNAPPROVED,
  privateKeyPem: privateKey.export({ format: "pem", type: "pkcs8" }),
  edge: `http://127.0.0.1:${EDGE_PORT}`, worker: `http://127.0.0.1:${WORKER_PORT}`,
}, null, 2));

const wrangler = spawn(process.execPath, [
  join(web, "node_modules/wrangler/bin/wrangler.js"), "dev", "--config", "dist/server/wrangler.json",
  "--ip", "127.0.0.1", "--port", String(WORKER_PORT), "--env-file", envFile, "--local", "--show-interactive-dev-session=false",
], { cwd: web, stdio: ["ignore", "inherit", "inherit"] });
wrangler.on("exit", code => { console.error(`wrangler exited (${code})`); process.exit(code ?? 1); });

const edge = http.createServer((req, res) => {
  const headers = { ...req.headers, host: `127.0.0.1:${WORKER_PORT}` };
  // Like Cloudflare Access: a client-supplied assertion is replaced, never trusted.
  delete headers["cf-access-jwt-assertion"];
  headers["cf-access-jwt-assertion"] = approvedToken();
  const upstream = http.request({ host: "127.0.0.1", port: WORKER_PORT, method: req.method, path: req.url, headers }, up => {
    res.writeHead(up.statusCode ?? 502, up.headers);
    up.pipe(res);
  });
  upstream.on("error", () => { res.writeHead(502, { "content-type": "text/plain" }); res.end("edge: worker not ready"); });
  req.pipe(upstream);
});
edge.listen(EDGE_PORT, "127.0.0.1", () => console.log(`SIMULATED_ACCESS_EDGE http://127.0.0.1:${EDGE_PORT} -> worker http://127.0.0.1:${WORKER_PORT} (state ${STATE_FILE})`));
for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => { wrangler.kill(); edge.close(); process.exit(0); });
