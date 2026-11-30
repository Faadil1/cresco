import { test, expect } from "@playwright/test";
import { createSign, createPrivateKey, generateKeyPairSync } from "node:crypto";
import { readdirSync, readFileSync, statSync } from "node:fs";
import http from "node:http";
import { tmpdir } from "node:os";
import { join, relative, sep, dirname } from "node:path";
import { fileURLToPath } from "node:url";

// F16 adversarial checks against the EXACT staging artifact through the local review harness.
// LOCAL evidence only: it proves the Worker's own fail-closed gate, isolation and headers; it does
// not prove the hosted Cloudflare Access configuration (that is verified after an authorized deploy,
// see docs/family/F16_PRIVATE_STAGING_HARDENING.md, "Post-deployment verification").
const web = join(dirname(fileURLToPath(import.meta.url)), "..");
// The harness writes its run state when the web server starts, after this file is first loaded.
let cached;
const harness = () => (cached ??= JSON.parse(readFileSync(join(tmpdir(), "cresco-family-staging-review", "state.json"), "utf8")));
const state = new Proxy({}, { get: (_, k) => harness()[k] });
const EDGE = new URL("http://127.0.0.1:3100");
const WORKER = new URL("http://127.0.0.1:3101");
const signingKey = () => createPrivateKey(state.privateKeyPem);
const b64u = v => Buffer.from(v).toString("base64url");
function token(over = {}, { signer = signingKey(), kid = state.kid, alg = "RS256" } = {}) {
  const now = Math.floor(Date.now() / 1000);
  const claims = { aud: [state.aud], iss: `https://${state.team}`, email: state.approved, iat: now, nbf: now, exp: now + 600, type: "app", ...over };
  const head = b64u(JSON.stringify({ alg, kid, typ: "JWT" }));
  const body = b64u(JSON.stringify(claims));
  return `${head}.${body}.${b64u(createSign("RSA-SHA256").update(`${head}.${body}`).sign(signer))}`;
}
/** Raw HTTP so paths are sent byte-for-byte (no client-side normalisation of "..", "%2e", "\\"). */
function raw(base, path, { method = "GET", headers = {} } = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: base.hostname, port: base.port, method, path, headers: { host: base.host, ...headers } }, res => {
      const chunks = [];
      res.on("data", c => chunks.push(c));
      res.on("end", () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks).toString("utf8") }));
    });
    req.on("error", reject);
    req.end();
  });
}
const walk = dir => readdirSync(dir).flatMap(n => statSync(join(dir, n)).isDirectory() ? walk(join(dir, n)) : [join(dir, n)]);
const clientAssets = walk(join(web, "dist/client/_next/static")).map(f => "/" + relative(join(web, "dist/client"), f).split(sep).join("/"));
const SECURITY_HEADERS = ["content-security-policy", "x-frame-options", "x-content-type-options", "referrer-policy", "permissions-policy", "cross-origin-opener-policy", "x-robots-tag", "cache-control"];
function expectHardened(res, label) {
  for (const h of SECURITY_HEADERS) expect(res.headers[h], `${label}: ${h}`).toBeTruthy();
  expect(res.headers["x-frame-options"], label).toBe("DENY");
  expect(res.headers["x-content-type-options"], label).toBe("nosniff");
  expect(res.headers["referrer-policy"], label).toBe("no-referrer");
  expect(res.headers["content-security-policy"], label).toContain("frame-ancestors 'none'");
  expect(res.headers["content-security-policy"], label).not.toMatch(/script-src[^;]*unsafe-(inline|eval)/);
}

const FAMILY_PAGES = ["/", "/try", "/try/home", "/try/learn", "/try/learn/c-save", "/try/learn/p-boundary", "/try/explore", "/try/explore/real",
  "/try/explore/real/apple/reason", "/try/portfolio", "/try/portfolio/paper", "/try/profile", "/try/parent", "/try/parent/key", "/try/parent/request",
  "/try/parent/learn", "/try/together", "/try/goal", "/try/lab"];
const CANONICAL_AND_INTERNAL = ["/worlds-fair", "/worlds-fair/desk", "/worlds-fair/desk?case=family", "/start", "/home", "/learn", "/explore", "/explore/AAPL",
  "/portfolio", "/profile", "/profile/limits", "/parent", "/parent/sign-in", "/parent/limits", "/parent/requests/1", "/invest/AAPL", "/lesson/1",
  "/onboarding/goal", "/how-it-works", "/family-practice", "/manifest.webmanifest", "/api/family", "/api/state", "/_next/image?url=%2Ficon.svg&w=64&q=75",
  "/_vinext/anything", "/wrangler.json", "/index.js", "/BUILD_ID", "/vinext-server.json", "/vinext-client-entry-manifest.json", "/_headers",
  "/.assetsignore", "/.vite/manifest.json", "/.dev.vars", "/.env", "/server/index.js", "/dist/server/wrangler.json", "/try/learn/not-a-lesson",
  "/try/explore/real/apple/not-a-step", "/try/explore/real/tesla/reason", "/_next/static/chunks/desk-ui-C4eKj_vH.js",
  "/_next/static/chunks/cresco-backend-DH-Evq6D.js", "/_next/static/chunks/index.browser.esm-khJUXiGw.js", "/cdn-cgi/access/certs"];
const TRAVERSAL = ["/try/../worlds-fair", "/try/%2e%2e/worlds-fair", "/try/%2E%2E/%2E%2E/wrangler.json", "/%74ry", "/TRY", "/Try/Home", "/try/", "/try/home/",
  "//try", "//worlds-fair", "/try\\..\\worlds-fair", "/try;/worlds-fair", "/try%00", "/try%2fhome", "/_next/static/../../server/index.js",
  "/_next/static/chunks/..%2f..%2f..%2fserver%2findex.js", "/_next/static/%2e%2e/%2e%2e/wrangler.json", "/_next/static/chunks/x.js%00.css",
  "/_next/static/", "/_next/static/chunks/", "/try/home.rsc/../../worlds-fair", "/worlds-fair.rsc", "/try/explore/real/apple/../../../../worlds-fair"];

test.describe("anonymous and invalid identities are denied on the Worker itself (workers.dev, preview, origin, alternate routes)", () => {
  for (const path of [...FAMILY_PAGES, ...CANONICAL_AND_INTERNAL, ...TRAVERSAL, clientAssets[0], clientAssets.find(p => p.endsWith(".css")), "/icon.svg", "/favicon.ico", "/robots.txt"]) {
    test(`anonymous GET ${path} -> 403, no app content`, async () => {
      const res = await raw(WORKER, path);
      expect(res.status).toBe(403);
      expectHardened(res, path);
      expect(res.body).toBe("Private review. Sign in with an approved Cloudflare Access identity.");
    });
  }
  for (const method of ["HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS", "TRACE"]) {
    test(`anonymous ${method} /try -> 403`, async () => {
      expect((await raw(WORKER, "/try", { method })).status).toBe(403);
    });
  }
  const invalid = {
    "unapproved identity": () => token({ email: state.unapproved }),
    "wrong Access application (AUD)": () => token({ aud: ["0".repeat(64)] }),
    "wrong team issuer": () => token({ iss: "https://another-team.cloudflareaccess.com" }),
    expired: () => token({ exp: Math.floor(Date.now() / 1000) - 3600 }),
    "service token without email": () => token({ email: undefined, common_name: "svc" }),
    "attacker-generated key": () => token({}, { signer: generateKeyPairSync("rsa", { modulusLength: 2048 }).privateKey }),
    "alg none": () => token().split(".").slice(0, 2).join(".") + ".",
    "random string": () => "not-a-token",
  };
  for (const [label, make] of Object.entries(invalid)) {
    test(`${label} -> 403 on pages and assets`, async () => {
      for (const path of ["/try", clientAssets[0]]) {
        const res = await raw(WORKER, path, { headers: { "cf-access-jwt-assertion": make() } });
        expect(res.status, path).toBe(403);
        expectHardened(res, path);
      }
    });
  }
  test("plain HTTP on a hosted name is redirected (308) before anything else, even with a valid assertion", async () => {
    for (const headers of [{ host: "family-review.example.org" }, { host: "family-review.example.org", "cf-access-jwt-assertion": token() }]) {
      const res = await raw(WORKER, "/try", { headers });
      expect(res.status).toBe(308);
      expectHardened(res, "redirect");
      expect(res.body).toBe("");
    }
  });
  test("a valid assertion only counts in the Access header: cookie, bearer and query forms are refused", async () => {
    const t = token();
    for (const [path, headers] of [["/try?cf-access-jwt-assertion=" + t, {}], ["/try", { cookie: `CF_Authorization=${t}` }], ["/try", { authorization: `Bearer ${t}` }]]) {
      expect((await raw(WORKER, path, { headers })).status).toBe(403);
    }
    expect((await raw(WORKER, "/try", { headers: { "cf-access-jwt-assertion": t } })).status).toBe(200);
  });
});

test.describe("approved adult cofounder (via the simulated Access edge)", () => {
  test("every Family page renders with the full header set and a fresh script nonce", async () => {
    const nonces = new Set();
    for (const path of FAMILY_PAGES) {
      const res = await raw(EDGE, path);
      expect(res.status, path).toBe(200);
      expectHardened(res, path);
      expect(res.headers["cache-control"], path).toBe("private, no-store");
      const nonce = /'nonce-([A-Za-z0-9_-]+)'/.exec(res.headers["content-security-policy"])[1];
      nonces.add(nonce);
      const scripts = [...res.body.matchAll(/<script\b[^>]*>/g)].map(m => m[0]);
      expect(scripts.length, path).toBeGreaterThan(0);
      for (const tag of scripts) expect(tag, `${path}: every script tag carries the nonce`).toContain(`nonce="${nonce}"`);
      expect(res.body, path).not.toMatch(/tradingview|worlds-fair|PublicKey/i);
    }
    expect(nonces.size).toBe(FAMILY_PAGES.length);
  });
  test("canonical, internal and build-output paths are 404 (not just hidden links)", async () => {
    for (const path of CANONICAL_AND_INTERNAL) {
      const res = await raw(EDGE, path);
      expect(res.status, path).toBe(404);
      expectHardened(res, path);
      expect(res.body, path).not.toMatch(/World|Solana|wrangler|prerenderSecret|ASSETS/);
    }
  });
  test("traversal, encoding, case and slash variants never reach a canonical page or build file", async () => {
    for (const path of TRAVERSAL) {
      const res = await raw(EDGE, path);
      expect([400, 404], `${path} -> ${res.status}`).toContain(res.status);
      expectHardened(res, path);
      expect(res.body, path).not.toMatch(/Delegated capital|World|"name":|prerenderSecret|export\{/);
    }
  });
  test("only GET and HEAD are accepted", async () => {
    for (const method of ["POST", "PUT", "PATCH", "DELETE", "OPTIONS"]) {
      const res = await raw(EDGE, "/try", { method });
      expect(res.status, method).toBe(405);
      expectHardened(res, method);
    }
    expect((await raw(EDGE, "/try", { method: "HEAD" })).status).toBe(200);
  });
  test("every client build asset is served hardened and immutable, and none contains canonical or Solana code", async () => {
    expect(clientAssets.length).toBeGreaterThan(20);
    for (const path of clientAssets) {
      const res = await raw(EDGE, path);
      expect(res.status, path).toBe(200);
      expectHardened(res, path);
      expect(res.headers["cache-control"], path).toBe("private, max-age=31536000, immutable");
      expect(res.body, path).not.toMatch(/tradingview|PublicKey|Keypair|rpc-websockets|worlds-fair|cresco-backend|stocklana/i);
    }
  });
  test("RSC navigation payloads follow the same allowlist", async () => {
    expect((await raw(EDGE, "/try/home.rsc", { headers: { rsc: "1" } })).status).toBe(200);
    expect((await raw(EDGE, "/worlds-fair.rsc", { headers: { rsc: "1" } })).status).toBe(404);
    expect((await raw(EDGE, "/worlds-fair", { headers: { rsc: "1" } })).status).toBe(404);
  });
  test("internal framework headers from the client cannot reach unlisted routes", async () => {
    for (const headers of [{ "x-vinext-cacheability-probe": "1" }, { "x-vinext-prerender-secret": "guess" }, { "x-middleware-subrequest": "proxy:proxy:proxy:proxy:proxy" }, { "next-router-state-tree": "x" }]) {
      expect((await raw(EDGE, "/worlds-fair", { headers })).status).toBe(404);
    }
  });
});

test.describe("browser: CSP, framing and third-party requests", () => {
  test("a Family journey runs with zero CSP violations and zero requests leaving 127.0.0.1", async ({ page }) => {
    const violations = [];
    const external = [];
    page.on("request", r => { if (!r.url().startsWith(state.edge)) external.push(r.url()); });
    await page.exposeFunction("__reportCsp", v => violations.push(v));
    await page.addInitScript(() => document.addEventListener("securitypolicyviolation", e => window.__reportCsp(`${e.violatedDirective} ${e.blockedURI}`)));
    for (const path of ["/", "/try", "/try/home", "/try/learn/c-save", "/try/explore/real/apple/reason", "/try/portfolio/paper", "/try/parent/key"]) {
      await page.goto(path, { waitUntil: "networkidle" });
      await expect(page.locator("main, [data-testid]").first()).toBeVisible();
    }
    await page.goto("/try", { waitUntil: "networkidle" });
    await page.getByTestId("welcome-start").click();
    await expect(page).toHaveURL(/\/try\/goal$/);
    expect(violations).toEqual([]);
    expect(external).toEqual([]);
  });
  test("the app cannot be framed by another origin", async ({ page }) => {
    await page.goto("about:blank");
    await page.setContent(`<iframe id="f" src="${state.edge}/try" width="400" height="300"></iframe>`);
    await page.waitForTimeout(1500);
    const frame = page.frames().find(f => f.url().startsWith(state.edge));
    const framedContent = frame ? await frame.evaluate(() => document.body?.innerText ?? "").catch(() => "") : "";
    expect(framedContent).not.toMatch(/Cresco|Family/i);
  });
  test("an inline script injected without the nonce is blocked by the CSP", async ({ page }) => {
    await page.goto("/try/home", { waitUntil: "networkidle" });
    const ran = await page.evaluate(() => new Promise(resolve => {
      window.__f16 = false;
      const s = document.createElement("script");
      s.textContent = "window.__f16 = true";
      document.head.appendChild(s);
      setTimeout(() => resolve(window.__f16), 200);
    }));
    expect(ran).toBe(false);
    // A script from a data: URL (another way to smuggle code in) is refused too. (eval cannot be
    // tested through page.evaluate, which DevTools runs outside the page CSP; the header test checks
    // that script-src has no 'unsafe-eval'.)
    const dataRan = await page.evaluate(() => new Promise(resolve => {
      window.__f16data = false;
      const s = document.createElement("script");
      s.src = "data:text/javascript,window.__f16data=true";
      s.onerror = () => resolve(window.__f16data);
      s.onload = () => resolve(window.__f16data);
      document.head.appendChild(s);
      setTimeout(() => resolve(window.__f16data), 500);
    }));
    expect(dataRan).toBe(false);
  });
});
