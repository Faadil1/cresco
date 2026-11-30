import { test, expect } from "@playwright/test";
import { readdirSync, readFileSync, statSync } from "node:fs";
import http from "node:http";
import { dirname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

// Public Family beta: exposure, abuse and disclosure checks on the EXACT beta artifact under local
// wrangler (scripts/serve-family-beta-review.mjs). LOCAL evidence only: it does not prove Cloudflare's
// hosted behaviour (DDoS protection, real client IPs, CPU accounting, billing).
const web = join(dirname(fileURLToPath(import.meta.url)), "..");
const LOCAL = new URL("http://127.0.0.1:3100");
const HOSTED = new URL("http://127.0.0.1:3201"); // Worker sees https://cresco-family-beta.example.workers.dev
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
function expectHardened(res, label) {
  for (const h of ["content-security-policy", "x-frame-options", "x-content-type-options", "referrer-policy", "cache-control"]) expect(res.headers[h], `${label}: ${h}`).toBeTruthy();
  expect(res.headers["x-frame-options"], label).toBe("DENY");
  expect(res.headers["x-content-type-options"], label).toBe("nosniff");
  expect(res.headers["content-security-policy"], label).toContain("frame-ancestors 'none'");
  expect(res.headers["content-security-policy"], label).not.toMatch(/script-src[^;]*unsafe-(inline|eval)/);
  expect(res.headers["set-cookie"], `${label}: no cookie`).toBeUndefined();
}

const PUBLIC_PAGES = ["/", "/beta", "/try", "/try/home", "/try/learn", "/try/learn/c-save", "/try/learn/p-boundary", "/try/explore", "/try/explore/real",
  "/try/explore/real/apple/price", "/try/portfolio", "/try/portfolio/paper", "/try/profile", "/try/parent", "/try/parent/key", "/try/parent/request",
  "/try/parent/learn", "/try/together", "/try/goal", "/try/lab"];
const CLOSED = ["/worlds-fair", "/worlds-fair/desk?case=family", "/start", "/home", "/parent/sign-in", "/invest/AAPL", "/lesson/1", "/onboarding/goal",
  "/how-it-works", "/family-practice", "/manifest.webmanifest", "/api/family", "/_next/image?url=%2Ficon.svg&w=64&q=75", "/_vinext/x", "/wrangler.json",
  "/index.js", "/BUILD_ID", "/vinext-server.json", "/vinext-client-entry-manifest.json", "/_headers", "/.assetsignore", "/.vite/manifest.json", "/.dev.vars",
  "/.env", "/cdn-cgi/access/certs", "/try/learn/not-a-lesson", "/try/explore/real/tesla/price", "/beta/x", "/BETA", "/beta.rsc/../worlds-fair"];
const TRAVERSAL = ["/try/../worlds-fair", "/try/%2e%2e/worlds-fair", "/%74ry", "/try/", "//try", "/try\\..\\worlds-fair", "/try%00", "/_next/static/../../server/index.js",
  "/_next/static/chunks/..%2f..%2f..%2fserver%2findex.js", "/worlds-fair.rsc"];

test.describe("public exposure (no login, no Access)", () => {
  test("every Family page and the disclosure page is public, hardened, cookie-free and carries the beta notice", async () => {
    for (const path of PUBLIC_PAGES) {
      const res = await raw(LOCAL, path);
      expect(res.status, path).toBe(200);
      expectHardened(res, path);
      expect(res.headers["cache-control"], path).toBe("private, no-store");
      expect(res.body, path).toContain('data-testid="beta-notice"');
      expect(res.body, path).toContain("The Parent view is simulated, not a real");
      const nonce = /'nonce-([A-Za-z0-9_-]+)'/.exec(res.headers["content-security-policy"])[1];
      for (const tag of res.body.match(/<script\b[^>]*>/g) ?? []) expect(tag, path).toContain(`nonce="${nonce}"`);
      // The simulated My Key uses a <form> for its limits; no field may ask for personal details.
      expect(res.body, path).not.toMatch(/<input[^>]+(type="(email|password|tel)"|autocomplete="(email|name|tel|bday|street-address)")|tradingview|worlds-fair/i);
    }
  });
  test("the disclosure page states beta, simulation, simulated parent controls and privacy", async () => {
    const body = (await raw(LOCAL, "/beta")).body;
    for (const text of ["About this beta", "Everything is a simulation", "no real money", "invented practice prices", "Nothing here is financial advice",
      "Parent controls are simulated", "there is no parent sign-in and no real authentication", "No accounts", "No analytics, advertising or tracking scripts",
      "sets no cookies", "Cloudflare receives your IP address"]) expect(body, text).toContain(text);
  });
  test("canonical, internal and build-output paths are 404; traversal variants never reach them", async () => {
    for (const path of [...CLOSED, ...TRAVERSAL]) {
      const res = await raw(LOCAL, path);
      expect([400, 404], `${path} -> ${res.status}`).toContain(res.status);
      expect(res.body, path).not.toMatch(/Delegated capital|"name":|prerenderSecret|export\{|ASSETS/);
    }
  });
  test("only GET and HEAD", async () => {
    for (const method of ["POST", "PUT", "PATCH", "DELETE", "OPTIONS"]) {
      const res = await raw(LOCAL, "/try", { method });
      expect(res.status, method).toBe(405);
      expectHardened(res, method);
    }
  });
  test("hashed build assets are served by the asset platform with the beta headers and contain no canonical or Solana code", async () => {
    expect(clientAssets.length).toBeGreaterThan(20);
    for (const path of clientAssets) {
      const res = await raw(LOCAL, path);
      expect(res.status, path).toBe(200);
      expect(res.headers["cache-control"], path).toBe("public, max-age=31536000, immutable");
      expect(res.headers["x-content-type-options"], path).toBe("nosniff");
      expect(res.headers["x-frame-options"], path).toBe("DENY");
      expect(res.headers["set-cookie"], path).toBeUndefined();
      expect(res.body, path).not.toMatch(/tradingview|PublicKey|Keypair|rpc-websockets|worlds-fair|cresco-backend|stocklana|cdn-cgi\/access/i);
    }
    const icon = await raw(LOCAL, "/icon.svg");
    expect(icon.status).toBe(200);
    expect(icon.headers["content-security-policy"]).toBe("default-src 'none'; frame-ancestors 'none'");
  });
});

test.describe("abuse resistance and HTTPS (hosted simulation)", () => {
  test("HTTPS-only headers apply on the hosted name", async () => {
    const res = await raw(HOSTED, "/try", { headers: { "cf-connecting-ip": "192.0.2.10" } });
    expect(res.status).toBe(200);
    expect(res.headers["strict-transport-security"]).toBe("max-age=31536000");
    expect(res.headers["content-security-policy"]).toContain("upgrade-insecure-requests");
  });
  test("one client is limited to 300 Worker requests per minute (429 with Retry-After); other clients are unaffected", async () => {
    test.setTimeout(120_000);
    const ip = `198.51.100.${Math.floor(Math.random() * 200) + 20}`;
    let ok = 0, limited = null;
    for (let i = 1; i <= 310 && !limited; i++) {
      const res = await raw(HOSTED, "/try/home.rsc", { headers: { "cf-connecting-ip": ip } });
      if (res.status === 200) ok++;
      else if (res.status === 429) limited = res;
    }
    expect(ok).toBe(300);
    expect(limited?.headers["retry-after"]).toBe("60");
    expectHardened(limited, "429");
    expect((await raw(HOSTED, "/try", { headers: { "cf-connecting-ip": "203.0.113.77" } })).status).toBe(200);
  });
});

test.describe("browser: no tracking, no storage, no third parties, no CSP violations", () => {
  test("a journey through every area leaves no cookie or storage behind and contacts only this site", async ({ page, context }) => {
    test.setTimeout(90_000);
    const external = [];
    const violations = [];
    page.on("request", r => { if (!r.url().startsWith(LOCAL.origin)) external.push(r.url()); });
    await page.exposeFunction("__reportCsp", v => violations.push(v));
    await page.addInitScript(() => document.addEventListener("securitypolicyviolation", e => window.__reportCsp(`${e.violatedDirective} ${e.blockedURI}`)));
    for (const path of ["/", "/beta", "/try", "/try/home", "/try/learn/c-save", "/try/explore/real/apple/price", "/try/portfolio/paper", "/try/parent/key", "/try/profile"]) {
      await page.goto(path, { waitUntil: "networkidle" });
      await expect(page.getByTestId("beta-notice")).toBeAttached();
    }
    await page.goto("/", { waitUntil: "networkidle" });
    await expect(page.getByTestId("beta-notice-top")).toBeInViewport();
    await page.getByTestId("beta-notice-top").getByRole("link", { name: "About this beta" }).click();
    await expect(page).toHaveURL(/\/beta$/);
    await expect(page.getByTestId("beta-disclosure")).toBeVisible();
    const stored = await page.evaluate(async () => ({
      cookie: document.cookie,
      local: localStorage.length,
      idb: (await indexedDB.databases?.())?.length ?? 0,
      sw: (await navigator.serviceWorker?.getRegistrations?.())?.length ?? 0,
    }));
    expect(stored).toEqual({ cookie: "", local: 0, idb: 0, sw: 0 });
    expect(await context.cookies()).toEqual([]);
    expect(external).toEqual([]);
    expect(violations).toEqual([]);
  });
});
