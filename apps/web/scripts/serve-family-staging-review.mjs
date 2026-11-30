#!/usr/bin/env node
// F16 LOCAL review harness for the private staging artifact. Not a deployment and not hosted
// security evidence. It runs the EXACT built artifact (dist/server/wrangler.json, unmodified) under
// local wrangler/workerd, several times with different configuration, and reproduces on 127.0.0.1
// what Cloudflare Access does in front of it. The harness is separate from the Worker: the artifact
// has no test hooks and no static-key support; it only ever fetches keys from its team's
// /cdn-cgi/access/certs endpoint.
//
//   127.0.0.1:3102  local "Access team" key endpoint: GET /cdn-cgi/access/certs serves the public key
//                   of a throw-away RSA key generated for this run. (Local-review teams of the form
//                   127.0.0.1:<port> are accepted by the gate only for loopback requests.)
//   127.0.0.1:3101  review Worker: team 127.0.0.1:3102. Anything reaching it without an Access
//                   assertion (an "anonymous" or bypass route) must be denied by the Worker itself.
//                   It ALSO carries CRESCO_ACCESS_JWKS = an attacker's key set, which must be ignored.
//   127.0.0.1:3100  SIMULATED Access edge: forwards to :3101, replacing any client assertion with one
//                   signed by the run's key for a fictional approved adult (reserved .invalid domain).
//   127.0.0.1:3103  HOSTED simulation A: the Worker sees https://family-review.example.org/... (wrangler
//                   --local-upstream), team = a real-form <team>.cloudflareaccess.com, CRESCO_ACCESS_JWKS
//                   = the attacker's key set, allowlist = the attacker's identity. Attacker tokens must be
//                   refused (the Worker tries the team's certs URL; the attacker's key set is never used).
//   127.0.0.1:3104  HOSTED simulation B: same https hosted URL, but the local-review team 127.0.0.1:3102
//                   and a valid review token: must be 503 (a loopback team is a configuration error there).
//   127.0.0.1:3105  EMERGENCY-SHUTDOWN state: the review Worker with the allowlist secret deleted -> 503.
//
// Run state for adversarial tests (throw-away keys, AUD, identities, ports) is written to
// <os tmpdir>/cresco-family-staging-review/state.json, outside dist/, so the artifact hash is unchanged.
// Usage: node scripts/serve-family-staging-review.mjs   (Ctrl+C to stop)
import { spawn } from "node:child_process";
import { createHash, createSign, generateKeyPairSync, randomBytes } from "node:crypto";
import { existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import http from "node:http";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const web = join(dirname(fileURLToPath(import.meta.url)), "..");
const P = { edge: 3100, worker: 3101, certs: 3102, hostedStatic: 3103, hostedLoopbackTeam: 3104, shutdown: 3105 };
export const STATE_DIR = join(tmpdir(), "cresco-family-staging-review");
export const STATE_FILE = join(STATE_DIR, "state.json");

if (!existsSync(join(web, "dist/FAMILY_STAGING_MANIFEST.json"))) {
  console.error('STAGING_REVIEW_BLOCKED: run "npm run build:family-staging" first');
  process.exit(1);
}

const LOCAL_TEAM = `127.0.0.1:${P.certs}`;
const LOCAL_ISS = `http://${LOCAL_TEAM}`;
const HOSTED_TEAM = "f16-hosted-simulation.cloudflareaccess.com";
const HOSTED_HOST = "family-review.example.org";
const AUD = randomBytes(32).toString("hex");
const KID = "review-" + randomBytes(6).toString("hex");
const ATTACKER_KID = "attacker-" + randomBytes(6).toString("hex");
const APPROVED = "approved-cofounder@review.invalid";
const UNAPPROVED = "someone-else@review.invalid";
const ATTACKER = "attacker@review.invalid";
const review = generateKeyPairSync("rsa", { modulusLength: 2048 });
const attacker = generateKeyPairSync("rsa", { modulusLength: 2048 });
const jwk = (pair, kid) => ({ ...pair.publicKey.export({ format: "jwk" }), kid, alg: "RS256", use: "sig" });
const sha = s => createHash("sha256").update(s).digest("hex");
const b64u = buf => Buffer.from(buf).toString("base64url");
function signToken(claims, key = review.privateKey, kid = KID) {
  const head = b64u(JSON.stringify({ alg: "RS256", kid, typ: "JWT" }));
  const body = b64u(JSON.stringify(claims));
  return `${head}.${body}.${b64u(createSign("RSA-SHA256").update(`${head}.${body}`).sign(key))}`;
}
const approvedToken = () => {
  const now = Math.floor(Date.now() / 1000);
  return signToken({ aud: [AUD], email: APPROVED, iss: LOCAL_ISS, iat: now, nbf: now, exp: now + 8 * 3600, type: "app", sub: "review-subject" });
};

mkdirSync(STATE_DIR, { recursive: true });
const attackerJwks = JSON.stringify({ keys: [jwk(attacker, ATTACKER_KID)] });
const envFile = (name, vars) => {
  const file = join(STATE_DIR, `${name}.env`);
  writeFileSync(file, Object.entries(vars).filter(([, v]) => v !== undefined).map(([k, v]) => `${k}='${v}'`).join("\n") + "\n", { mode: 0o600 });
  return file;
};
const base = { CRESCO_ACCESS_AUD: AUD, CRESCO_ACCESS_JWKS: attackerJwks };
const workers = [
  { name: "review", port: P.worker, env: { ...base, CRESCO_ACCESS_TEAM_DOMAIN: LOCAL_TEAM, CRESCO_STAGING_ALLOWED_EMAIL_SHA256: sha(APPROVED) } },
  { name: "hosted-static", port: P.hostedStatic, hosted: true, env: { ...base, CRESCO_ACCESS_TEAM_DOMAIN: HOSTED_TEAM, CRESCO_STAGING_ALLOWED_EMAIL_SHA256: `${sha(ATTACKER)},${sha(APPROVED)}` } },
  { name: "hosted-loopback-team", port: P.hostedLoopbackTeam, hosted: true, env: { ...base, CRESCO_ACCESS_TEAM_DOMAIN: LOCAL_TEAM, CRESCO_STAGING_ALLOWED_EMAIL_SHA256: sha(APPROVED) } },
  { name: "shutdown", port: P.shutdown, env: { ...base, CRESCO_ACCESS_TEAM_DOMAIN: LOCAL_TEAM } },
];

const certRequests = [];
const writeState = () => writeFileSync(STATE_FILE, JSON.stringify({
  aud: AUD, kid: KID, attackerKid: ATTACKER_KID, localTeam: LOCAL_TEAM, localIss: LOCAL_ISS, hostedTeam: HOSTED_TEAM, hostedHost: HOSTED_HOST,
  approved: APPROVED, unapproved: UNAPPROVED, attacker: ATTACKER,
  privateKeyPem: review.privateKey.export({ format: "pem", type: "pkcs8" }),
  attackerPrivateKeyPem: attacker.privateKey.export({ format: "pem", type: "pkcs8" }),
  ports: P, edge: `http://127.0.0.1:${P.edge}`, worker: `http://127.0.0.1:${P.worker}`, certRequests,
}, null, 2), { mode: 0o600 });
writeState();

const certs = http.createServer((req, res) => {
  certRequests.push(`${req.method} ${req.url}`);
  writeState();
  if (req.method === "GET" && req.url === "/cdn-cgi/access/certs") {
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ keys: [jwk(review, KID)] }));
  } else { res.writeHead(404); res.end(); }
});
certs.listen(P.certs, "127.0.0.1");

const children = workers.map((w, i) => {
  const persist = join(STATE_DIR, `wrangler-state-${w.name}`);
  rmSync(persist, { recursive: true, force: true });
  const args = [join(web, "node_modules/wrangler/bin/wrangler.js"), "dev", "--config", "dist/server/wrangler.json",
    "--ip", "127.0.0.1", "--port", String(w.port), "--inspector-port", String(9301 + i), "--persist-to", persist,
    "--env-file", envFile(w.name, w.env), "--local", "--show-interactive-dev-session=false"];
  if (w.hosted) args.push("--local-upstream", HOSTED_HOST, "--upstream-protocol", "https");
  const child = spawn(process.execPath, args, { cwd: web, stdio: ["ignore", i === 0 ? "inherit" : "ignore", "inherit"], env: { ...process.env, WRANGLER_SEND_METRICS: "false" } });
  child.on("exit", code => { console.error(`wrangler (${w.name}) exited (${code})`); process.exit(code ?? 1); });
  return child;
});

const up = port => new Promise(resolve => {
  const q = http.get({ host: "127.0.0.1", port, path: "/try" }, r => { r.resume(); resolve(true); });
  q.on("error", () => resolve(false));
});
for (const w of workers) while (!(await up(w.port))) await new Promise(r => setTimeout(r, 500));

const edge = http.createServer((req, res) => {
  const headers = { ...req.headers, host: `127.0.0.1:${P.worker}` };
  // Like Cloudflare Access: a client-supplied assertion is replaced, never trusted.
  delete headers["cf-access-jwt-assertion"];
  headers["cf-access-jwt-assertion"] = approvedToken();
  const upstream = http.request({ host: "127.0.0.1", port: P.worker, method: req.method, path: req.url, headers }, r => {
    res.writeHead(r.statusCode ?? 502, r.headers);
    r.pipe(res);
  });
  upstream.on("error", () => { res.writeHead(502, { "content-type": "text/plain" }); res.end("edge: worker not ready"); });
  req.pipe(upstream);
});
edge.listen(P.edge, "127.0.0.1", () => console.log(`SIMULATED_ACCESS_EDGE http://127.0.0.1:${P.edge} -> review worker :${P.worker}; hosted simulations :${P.hostedStatic} :${P.hostedLoopbackTeam}; shutdown :${P.shutdown}; certs :${P.certs} (state ${STATE_FILE})`));
for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => { for (const c of children) c.kill(); edge.close(); certs.close(); process.exit(0); });
