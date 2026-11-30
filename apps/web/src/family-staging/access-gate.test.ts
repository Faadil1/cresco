// @vitest-environment node
import { createHash, createSign, generateKeyPairSync } from "node:crypto";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  __resetJwksCacheForTests, checkAccess, httpsRedirectTarget, contentSecurityPolicy, denial, hardenResponse, newNonce, PERMISSIONS_POLICY, readGateConfig,
} from "./access-gate";

const TEAM = "review-team.cloudflareaccess.com";
const AUD = "a".repeat(64);
const APPROVED = "approved-cofounder@review.invalid";
const sha = (s: string) => createHash("sha256").update(s).digest("hex");
const keyA = generateKeyPairSync("rsa", { modulusLength: 2048 });
const keyB = generateKeyPairSync("rsa", { modulusLength: 2048 });
const jwks = (pair = keyA, kid = "k1") => JSON.stringify({ keys: [{ ...pair.publicKey.export({ format: "jwk" }), kid, alg: "RS256" }] });
const b64u = (v: string | Buffer) => Buffer.from(v).toString("base64url");
const NOW = 1_800_000_000;

function sign(claims: Record<string, unknown>, opts: { key?: typeof keyA; kid?: string; alg?: string } = {}) {
  const head = b64u(JSON.stringify({ alg: opts.alg ?? "RS256", kid: opts.kid ?? "k1", typ: "JWT" }));
  const body = b64u(JSON.stringify(claims));
  const sig = createSign("RSA-SHA256").update(`${head}.${body}`).sign((opts.key ?? keyA).privateKey);
  return `${head}.${body}.${b64u(sig)}`;
}
const good = (over: Record<string, unknown> = {}) =>
  ({ aud: [AUD], iss: `https://${TEAM}`, email: APPROVED, iat: NOW, nbf: NOW, exp: NOW + 600, type: "app", ...over });
const env = (over: Record<string, string | undefined> = {}) => ({
  CRESCO_ACCESS_TEAM_DOMAIN: TEAM, CRESCO_ACCESS_AUD: AUD, CRESCO_STAGING_ALLOWED_EMAIL_SHA256: sha(APPROVED), CRESCO_ACCESS_JWKS: jwks(), ...over,
});
const req = (token?: string, headerName = "Cf-Access-Jwt-Assertion") =>
  new Request("https://staging.example/try", token === undefined ? {} : { headers: { [headerName]: token } });
const run = (token: string | undefined, e: Record<string, string | undefined> = env(), fetcher?: typeof fetch) =>
  checkAccess(req(token), e, { nowMs: NOW * 1000, fetcher });

beforeEach(() => __resetJwksCacheForTests());

describe("F16 staging access gate: configuration fails closed", () => {
  it.each([
    ["nothing configured", {}],
    ["no team", { CRESCO_ACCESS_TEAM_DOMAIN: "" }],
    ["team not an Access team domain", { CRESCO_ACCESS_TEAM_DOMAIN: "evil.example.com" }],
    ["team look-alike", { CRESCO_ACCESS_TEAM_DOMAIN: "x.cloudflareaccess.com.evil.example" }],
    ["no AUD", { CRESCO_ACCESS_AUD: "" }],
    ["malformed AUD", { CRESCO_ACCESS_AUD: "abc" }],
    ["empty allowlist", { CRESCO_STAGING_ALLOWED_EMAIL_SHA256: "" }],
    ["plain email in allowlist", { CRESCO_STAGING_ALLOWED_EMAIL_SHA256: APPROVED }],
    ["oversized allowlist", { CRESCO_STAGING_ALLOWED_EMAIL_SHA256: Array.from({ length: 21 }, (_, i) => sha(`p${i}@review.invalid`)).join(",") }],
  ])("%s -> 503 for everyone, even with a valid token", async (_, over) => {
    const e = Object.keys(over).length ? env(over) : {};
    expect(await run(sign(good()), e)).toEqual({ ok: false, status: 503, reason: "STAGING_ACCESS_NOT_CONFIGURED" });
  });
  it("accepts a comma or whitespace separated allowlist of SHA-256 digests", () => {
    expect(readGateConfig(env({ CRESCO_STAGING_ALLOWED_EMAIL_SHA256: `${sha("a@b.invalid")}, ${sha(APPROVED)}\n` }))?.allowlist.size).toBe(2);
  });
});

describe("F16 staging access gate: only an approved adult cofounder passes", () => {
  it("a valid assertion for an approved identity passes", async () => {
    expect(await run(sign(good()))).toEqual({ ok: true, emailSha256: sha(APPROVED) });
  });
  it("email matching is case-insensitive and trims whitespace", async () => {
    expect((await run(sign(good({ email: "  Approved-Cofounder@Review.INVALID " })))).ok).toBe(true);
  });
  it.each([
    ["missing assertion", undefined, "ACCESS_ASSERTION_MISSING"],
    ["empty assertion", "", "ACCESS_ASSERTION_MISSING"],
    ["two-part token", "a.b", "ACCESS_ASSERTION_MALFORMED"],
    ["garbage", "x.y.z", "ACCESS_ASSERTION_INVALID"],
    ["oversized", "a".repeat(9000) + ".b.c", "ACCESS_ASSERTION_MALFORMED"],
  ])("%s -> 403", async (_, token, reason) => {
    expect(await run(token as string | undefined)).toEqual({ ok: false, status: 403, reason });
  });
  it("only the Cf-Access-Jwt-Assertion header is read (cookies, query strings and other headers are ignored)", async () => {
    const token = sign(good());
    for (const r of [
      new Request(`https://staging.example/try?token=${token}`),
      new Request("https://staging.example/try", { headers: { cookie: `CF_Authorization=${token}` } }),
      new Request("https://staging.example/try", { headers: { authorization: `Bearer ${token}` } }),
    ]) expect((await checkAccess(r, env(), { nowMs: NOW * 1000 })).ok).toBe(false);
  });
  it.each([
    ["alg none", () => { const t = sign(good()).split("."); return `${b64u(JSON.stringify({ alg: "none", kid: "k1" }))}.${t[1]}.`; }, "ACCESS_ASSERTION_ALG"],
    ["HS256 header", () => sign(good(), { alg: "HS256" }), "ACCESS_ASSERTION_ALG"],
    ["unknown key id", () => sign(good(), { kid: "other" }), "ACCESS_KEY_UNKNOWN"],
    ["signed by another key", () => sign(good(), { key: keyB }), "ACCESS_SIGNATURE_INVALID"],
    ["tampered payload", () => { const [h, , s] = sign(good()).split("."); return `${h}.${b64u(JSON.stringify(good({ email: "x@review.invalid" })))}.${s}`; }, "ACCESS_SIGNATURE_INVALID"],
    ["wrong AUD", () => sign(good({ aud: ["b".repeat(64)] })), "ACCESS_AUD_MISMATCH"],
    ["AUD as string of another app", () => sign(good({ aud: "c".repeat(64) })), "ACCESS_AUD_MISMATCH"],
    ["wrong issuer", () => sign(good({ iss: "https://other-team.cloudflareaccess.com" })), "ACCESS_ISSUER_MISMATCH"],
    ["http issuer", () => sign(good({ iss: `http://${TEAM}` })), "ACCESS_ISSUER_MISMATCH"],
    ["expired", () => sign(good({ exp: NOW - 61 })), "ACCESS_EXPIRED"],
    ["no expiry", () => sign(good({ exp: undefined })), "ACCESS_EXPIRED"],
    ["not yet valid", () => sign(good({ nbf: NOW + 120 })), "ACCESS_NOT_YET_VALID"],
    ["issued in the future", () => sign(good({ iat: NOW + 120 })), "ACCESS_NOT_YET_VALID"],
    ["service token (no email)", () => sign(good({ email: undefined, common_name: "svc.access" })), "ACCESS_NOT_A_PERSON"],
    ["identity not on the allowlist", () => sign(good({ email: "someone-else@review.invalid" })), "ACCESS_NOT_APPROVED"],
  ])("%s -> 403", async (_, make, reason) => {
    expect(await run(make())).toEqual({ ok: false, status: 403, reason });
  });
  it("allows 60 s of clock skew and no more", async () => {
    expect((await run(sign(good({ exp: NOW - 59 })))).ok).toBe(true);
    expect((await run(sign(good({ nbf: NOW + 59 })))).ok).toBe(true);
  });
});

describe("F16 staging access gate: hosted signing keys", () => {
  it("fetches keys only from https://<team>/cdn-cgi/access/certs and caches them", async () => {
    const fetcher = vi.fn(async (url: string) => { void url; return new Response(jwks()); });
    const e = env({ CRESCO_ACCESS_JWKS: undefined });
    expect((await run(sign(good()), e, fetcher as unknown as typeof fetch)).ok).toBe(true);
    expect((await run(sign(good()), e, fetcher as unknown as typeof fetch)).ok).toBe(true);
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(fetcher.mock.calls[0][0]).toBe(`https://${TEAM}/cdn-cgi/access/certs`);
  });
  it("denies when the key endpoint fails or returns no usable key", async () => {
    const e = env({ CRESCO_ACCESS_JWKS: undefined });
    expect(await run(sign(good()), e, (async () => new Response("no", { status: 500 })) as unknown as typeof fetch)).toMatchObject({ ok: false, status: 403 });
    __resetJwksCacheForTests();
    expect(await run(sign(good()), e, (async () => { throw new Error("offline"); }) as unknown as typeof fetch)).toMatchObject({ ok: false, status: 403 });
    __resetJwksCacheForTests();
    expect(await run(sign(good()), e, (async () => new Response(JSON.stringify({ keys: [{ kty: "EC", kid: "k1" }] }))) as unknown as typeof fetch)).toMatchObject({ ok: false, reason: "ACCESS_KEY_UNKNOWN" });
  });
});

describe("F16 staging transport", () => {
  it("plain HTTP on a hosted name is redirected to the same HTTPS URL; HTTPS and loopback are not", () => {
    expect(httpsRedirectTarget(new URL("http://family-review.example.org/try/home?x=1"))).toBe("https://family-review.example.org/try/home?x=1");
    expect(httpsRedirectTarget(new URL("http://cresco-family-staging.example.workers.dev/"))).toBe("https://cresco-family-staging.example.workers.dev/");
    expect(httpsRedirectTarget(new URL("https://family-review.example.org/try"))).toBeNull();
    for (const local of ["http://127.0.0.1:3100/try", "http://localhost:3100/try", "http://[::1]:3100/try"]) expect(httpsRedirectTarget(new URL(local))).toBeNull();
  });
});

describe("F16 staging security headers", () => {
  it("CSP: nonce scripts, no unsafe-inline/unsafe-eval scripts, no framing, no third parties", () => {
    const csp = contentSecurityPolicy("N0nce", false);
    expect(csp).toContain("default-src 'none'");
    expect(csp).toContain("script-src 'self' 'nonce-N0nce'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("base-uri 'none'");
    expect(csp).not.toMatch(/unsafe-eval|https?:|\*/);
    const script = csp.split("; ").find(d => d.startsWith("script-src"))!;
    expect(script).not.toContain("unsafe-inline");
    expect(csp.match(/'unsafe-inline'/g)).toHaveLength(1); // only style-src-attr (documented framework exception)
    expect(csp).not.toContain("upgrade-insecure-requests");
    expect(contentSecurityPolicy("N0nce", true)).toContain("upgrade-insecure-requests");
  });
  it("nonces are fresh and header-safe", () => {
    const a = newNonce(), b = newNonce();
    expect(a).not.toBe(b);
    expect(a).toMatch(/^[A-Za-z0-9_-]{24}$/);
  });
  it("every response gets the full header set; HSTS only over HTTPS", async () => {
    for (const https of [false, true]) {
      const res = hardenResponse(new Response("x", { status: 302, headers: { location: "/try", "x-powered-by": "x" } }), { nonce: "n", https });
      expect(res.status).toBe(302);
      expect(res.headers.get("x-frame-options")).toBe("DENY");
      expect(res.headers.get("x-content-type-options")).toBe("nosniff");
      expect(res.headers.get("referrer-policy")).toBe("no-referrer");
      expect(res.headers.get("permissions-policy")).toBe(PERMISSIONS_POLICY);
      expect(res.headers.get("cross-origin-opener-policy")).toBe("same-origin");
      expect(res.headers.get("x-robots-tag")).toContain("noindex");
      expect(res.headers.get("cache-control")).toBe("private, no-store");
      expect(res.headers.get("x-powered-by")).toBeNull();
      expect(res.headers.get("strict-transport-security")).toBe(https ? "max-age=31536000" : null);
    }
    const d = denial(403, "n", true);
    expect(d.status).toBe(403);
    expect(d.headers.get("content-security-policy")).toContain("frame-ancestors 'none'");
    expect(await d.text()).not.toMatch(/@|token|aud/i);
  });
  it("Permissions-Policy turns every listed powerful feature off", () => {
    for (const f of ["camera", "microphone", "geolocation", "payment", "usb", "browsing-topics"]) expect(PERMISSIONS_POLICY).toContain(`${f}=()`);
    expect(PERMISSIONS_POLICY).not.toMatch(/=\((?!\))/);
  });
});

describe("F16 staging app tree", () => {
  const web = join(__dirname, "..", "..");
  const walk = (dir: string): string[] => readdirSync(dir).flatMap(n => statSync(join(dir, n)).isDirectory() ? walk(join(dir, n)) : [join(dir, n)]);
  const canonicalTry = walk(join(web, "src/app/try")).filter(f => /\/(page|layout)\.tsx$/.test(f)).map(f => relative(join(web, "src/app"), f)).sort();
  const stagingFiles = walk(join(web, "src/family-staging/app"));
  const stagingTry = stagingFiles.filter(f => f.includes("/app/try/")).map(f => relative(join(web, "src/family-staging/app"), f)).sort();
  it("mirrors every Family /try page and layout, and nothing else under /try", () => {
    expect(stagingTry).toEqual(canonicalTry);
  });
  it("every /try entry is a pure re-export of the canonical module (one source of truth, no new UX)", () => {
    for (const f of stagingTry) {
      const mod = `@/app/${f.replace(/\.tsx$/, "")}`;
      expect(readFileSync(join(web, "src/family-staging/app", f), "utf8")).toBe(`export * from "${mod}";\nexport { default } from "${mod}";\n`);
    }
  });
  it("the staging root files import no canonical store, backend, shell or World's Fair module", () => {
    const forbidden = /@\/(state|services|hooks\/data|mocks\/family)|components\/(shell|site-header)|worlds-fair|@\/app\/(layout|page)"/;
    for (const f of stagingFiles.filter(f => /\.(tsx?|mjs)$/.test(f) && !f.endsWith(".test.ts"))) {
      expect(readFileSync(f, "utf8"), f).not.toMatch(forbidden);
    }
  });
});
