/**
 * F16 private staging: fail-closed adult-cofounder access gate and security headers.
 *
 * Pure module (Web Crypto + fetch only), imported by the staging Worker entry
 * (src/family-staging/worker.ts) and unit-tested in Node (access-gate.test.ts).
 *
 * Every request that reaches the staging Worker, on ANY hostname that routes to it
 * (custom domain, workers.dev, preview/version URL, alternate route), must carry a valid
 * Cloudflare Access application token in the `Cf-Access-Jwt-Assertion` header:
 *   - RS256 signature by a key published by the configured Access team, fetched from
 *     https://<team>.cloudflareaccess.com/cdn-cgi/access/certs (the ONLY key source: there is no
 *     static or configured key set, and no variable can supply or override keys);
 *   - `aud` contains the configured Access application AUD tag; `iss` is exactly the team origin;
 *   - numeric `exp` and `iat` (and `nbf` if present), not expired, not in the future (60 s leeway),
 *     and a lifetime `exp - iat` of at most 24 h (the staging Access session is 8 h; Access app
 *     tokens expire with the session, so a longer-lived token means a misconfigured application);
 *   - an `email` claim (service tokens, which have none, are refused);
 *   - SHA-256(lower-cased email) is in the configured allowlist of approved adult cofounders.
 * Missing or invalid configuration denies every request (503). No secret link, query string,
 * cookie or header other than the Access assertion is accepted. Cloudflare Access in front of
 * the hostname is the primary control; this gate makes a missing or misrouted Access policy
 * fail closed instead of open.
 *
 * LOCAL REVIEW ONLY: the team may instead be `127.0.0.1:<port>` (the review harness's own key
 * endpoint, http://127.0.0.1:<port>/cdn-cgi/access/certs, issuer http://127.0.0.1:<port>). That form
 * is accepted only when the request itself arrives on a loopback host; on any other host it is a
 * configuration error (503). A hosted Worker also cannot reach a loopback address.
 *
 * Signing keys are cached per isolate for 10 minutes; an unknown key id triggers a refetch at most
 * every 30 s. A key Cloudflare withdraws can therefore stay trusted for up to 10 minutes; the
 * immediate shutdown is deleting the allowlist secret (every request 503).
 *
 * No email address is stored in the repository: the allowlist holds SHA-256 hex digests and is
 * supplied as a Worker secret at deployment time.
 */

export type StagingEnv = {
  /** "<team>.cloudflareaccess.com" (Worker var). Local review harness only: "127.0.0.1:<port>". */
  CRESCO_ACCESS_TEAM_DOMAIN?: string;
  /** The Access application's AUD tag, 64 hex characters (Worker var or secret). */
  CRESCO_ACCESS_AUD?: string;
  /** Comma/space separated SHA-256 hex digests of approved lower-cased emails (Worker secret). */
  CRESCO_STAGING_ALLOWED_EMAIL_SHA256?: string;
};

export type GateDecision =
  | { ok: true; emailSha256: string }
  | { ok: false; status: 403 | 503; reason: string };

const TEAM_DOMAIN = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.cloudflareaccess\.com$/;
const LOCAL_REVIEW_TEAM = /^127\.0\.0\.1:[1-9][0-9]{1,4}$/;
const LOOPBACK_HOSTS = new Set(["127.0.0.1", "localhost", "[::1]"]);
const HEX64 = /^[0-9a-f]{64}$/;
const LEEWAY_SECONDS = 60;
export const MAX_TOKEN_LIFETIME_SECONDS = 24 * 60 * 60;
export const JWKS_TTL_MS = 10 * 60 * 1000;
export const JWKS_REFRESH_MIN_MS = 30 * 1000;

type Jwk = JsonWebKey & { kid?: string; alg?: string };
type JwksCacheEntry = { origin: string; keys: Map<string, CryptoKey>; fetchedAt: number };
let jwksCache: JwksCacheEntry | null = null;

export function __resetJwksCacheForTests() {
  jwksCache = null;
}

/** `origin` is the only place keys come from and the only accepted issuer. */
export type GateConfig = { origin: string; aud: string; allowlist: Set<string> };

/**
 * Parses and validates the staging access configuration for this request. Anything malformed,
 * and a local-review team on a non-loopback request, returns null (deny every request).
 */
export function readGateConfig(env: StagingEnv | undefined, requestUrl: URL): GateConfig | null {
  const team = (env?.CRESCO_ACCESS_TEAM_DOMAIN ?? "").trim().toLowerCase();
  const aud = (env?.CRESCO_ACCESS_AUD ?? "").trim().toLowerCase();
  const list = (env?.CRESCO_STAGING_ALLOWED_EMAIL_SHA256 ?? "")
    .split(/[\s,]+/)
    .map(s => s.trim().toLowerCase())
    .filter(Boolean);
  if (!HEX64.test(aud)) return null;
  if (list.length === 0 || list.length > 20 || !list.every(h => HEX64.test(h))) return null;
  let origin: string;
  if (TEAM_DOMAIN.test(team)) origin = `https://${team}`;
  else if (LOCAL_REVIEW_TEAM.test(team) && Number(team.split(":")[1]) <= 65535 && LOOPBACK_HOSTS.has(requestUrl.hostname)) origin = `http://${team}`;
  else return null;
  return { origin, aud, allowlist: new Set(list) };
}

function b64urlToBytes(input: string): Uint8Array<ArrayBuffer> {
  if (!/^[A-Za-z0-9_-]*$/.test(input)) throw new Error("bad base64url");
  const pad = input.length % 4 === 0 ? "" : "=".repeat(4 - (input.length % 4));
  const bin = atob(input.replace(/-/g, "+").replace(/_/g, "/") + pad);
  const out = new Uint8Array(new ArrayBuffer(bin.length));
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function decodeJson(part: string): Record<string, unknown> {
  const value = JSON.parse(new TextDecoder().decode(b64urlToBytes(part)));
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("bad json");
  return value as Record<string, unknown>;
}

async function importKeys(jwksText: string): Promise<Map<string, CryptoKey>> {
  const parsed = JSON.parse(jwksText) as { keys?: Jwk[] };
  const keys = new Map<string, CryptoKey>();
  for (const jwk of parsed.keys ?? []) {
    if (jwk.kty !== "RSA" || !jwk.kid || (jwk.alg && jwk.alg !== "RS256")) continue;
    const key = await crypto.subtle.importKey(
      "jwk",
      { kty: "RSA", n: jwk.n, e: jwk.e, alg: "RS256", ext: true },
      { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
      false,
      ["verify"],
    );
    keys.set(jwk.kid, key);
  }
  return keys;
}

async function keyFor(config: GateConfig, kid: string, fetcher: typeof fetch, now: number): Promise<CryptoKey | null> {
  const same = jwksCache !== null && jwksCache.origin === config.origin;
  const fresh = same && now - jwksCache!.fetchedAt < JWKS_TTL_MS;
  const canRefresh = !same || now - jwksCache!.fetchedAt >= JWKS_REFRESH_MIN_MS;
  if (fresh && jwksCache!.keys.has(kid)) return jwksCache!.keys.get(kid)!;
  if (!fresh || canRefresh) {
    // The only outbound request this Worker ever makes: the Access team's public signing keys.
    const res = await fetcher(`${config.origin}/cdn-cgi/access/certs`, { headers: { accept: "application/json" }, redirect: "manual" });
    if (!res.ok) return null;
    jwksCache = { origin: config.origin, keys: await importKeys(await res.text()), fetchedAt: now };
  }
  return jwksCache?.origin === config.origin ? jwksCache.keys.get(kid) ?? null : null;
}

export async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, "0")).join("");
}

const isTime = (v: unknown): v is number => typeof v === "number" && Number.isSafeInteger(v) && v > 0;

/** Decides whether this request is from an approved adult cofounder. Never throws: errors deny. */
export async function checkAccess(
  request: Request,
  env: StagingEnv | undefined,
  options: { fetcher?: typeof fetch; nowMs?: number } = {},
): Promise<GateDecision> {
  let url: URL;
  try {
    url = new URL(request.url);
  } catch {
    return { ok: false, status: 403, reason: "ACCESS_BAD_URL" };
  }
  const config = readGateConfig(env, url);
  if (!config) return { ok: false, status: 503, reason: "STAGING_ACCESS_NOT_CONFIGURED" };
  const token = request.headers.get("cf-access-jwt-assertion");
  if (!token) return { ok: false, status: 403, reason: "ACCESS_ASSERTION_MISSING" };
  try {
    const parts = token.trim().split(".");
    if (parts.length !== 3 || token.length > 8192) return { ok: false, status: 403, reason: "ACCESS_ASSERTION_MALFORMED" };
    const header = decodeJson(parts[0]);
    const claims = decodeJson(parts[1]);
    if (header.alg !== "RS256" || typeof header.kid !== "string" || header.kid === "") return { ok: false, status: 403, reason: "ACCESS_ASSERTION_ALG" };
    const nowMs = options.nowMs ?? Date.now();
    const key = await keyFor(config, header.kid, options.fetcher ?? fetch, nowMs);
    if (!key) return { ok: false, status: 403, reason: "ACCESS_KEY_UNKNOWN" };
    const valid = await crypto.subtle.verify(
      "RSASSA-PKCS1-v1_5",
      key,
      b64urlToBytes(parts[2]),
      new TextEncoder().encode(`${parts[0]}.${parts[1]}`),
    );
    if (!valid) return { ok: false, status: 403, reason: "ACCESS_SIGNATURE_INVALID" };
    const now = Math.floor(nowMs / 1000);
    const aud = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
    if (!aud.includes(config.aud)) return { ok: false, status: 403, reason: "ACCESS_AUD_MISMATCH" };
    if (claims.iss !== config.origin) return { ok: false, status: 403, reason: "ACCESS_ISSUER_MISMATCH" };
    if (!isTime(claims.exp) || !isTime(claims.iat) || (claims.nbf !== undefined && !isTime(claims.nbf))) {
      return { ok: false, status: 403, reason: "ACCESS_TIME_CLAIMS_INVALID" };
    }
    if (claims.exp + LEEWAY_SECONDS < now) return { ok: false, status: 403, reason: "ACCESS_EXPIRED" };
    if ((claims.nbf ?? 0) - LEEWAY_SECONDS > now || claims.iat - LEEWAY_SECONDS > now) return { ok: false, status: 403, reason: "ACCESS_NOT_YET_VALID" };
    if (claims.exp <= claims.iat || claims.exp - claims.iat > MAX_TOKEN_LIFETIME_SECONDS) return { ok: false, status: 403, reason: "ACCESS_LIFETIME_INVALID" };
    if (typeof claims.email !== "string" || !claims.email.includes("@")) return { ok: false, status: 403, reason: "ACCESS_NOT_A_PERSON" };
    const emailSha256 = await sha256Hex(claims.email.trim().toLowerCase());
    if (!config.allowlist.has(emailSha256)) return { ok: false, status: 403, reason: "ACCESS_NOT_APPROVED" };
    return { ok: true, emailSha256 };
  } catch {
    return { ok: false, status: 403, reason: "ACCESS_ASSERTION_INVALID" };
  }
}

/* ------------------------------------------------------------------ transport */

/** HTTPS URL to redirect a plain-HTTP, non-loopback request to; null when no redirect applies. */
export function httpsRedirectTarget(url: URL): string | null {
  if (url.protocol === "https:" || LOOPBACK_HOSTS.has(url.hostname)) return null;
  return `https://${url.host}${url.pathname}${url.search}`;
}

/* ------------------------------------------------------------------ headers */

export function newNonce(): string {
  const bytes = new Uint8Array(18);
  crypto.getRandomValues(bytes);
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/**
 * Content-Security-Policy for the staging Worker. Framework exceptions (documented in
 * docs/family/F16_PRIVATE_STAGING_HARDENING.md):
 *  - script-src uses a per-request nonce; vinext reads it from the request CSP header and puts it
 *    on its bootstrap, RSC payload and modulepreload tags. 'self' allows the hashed chunks loaded
 *    by dynamic import(). No 'unsafe-inline', no 'unsafe-eval'.
 *  - style-src-attr 'unsafe-inline': React `style={...}` props render as style attributes (layout
 *    widths in progress bars and illustrations). Attribute styles cannot run script.
 *  - img-src data: inline SVG/data images used by illustrations and fonts' CSS.
 */
export function contentSecurityPolicy(nonce: string, https: boolean): string {
  const directives = [
    "default-src 'none'",
    `script-src 'self' 'nonce-${nonce}'`,
    `style-src 'self' 'nonce-${nonce}'`,
    "style-src-attr 'unsafe-inline'",
    "img-src 'self' data:",
    "font-src 'self'",
    "connect-src 'self'",
    "manifest-src 'self'",
    "media-src 'none'",
    "object-src 'none'",
    "frame-src 'none'",
    "child-src 'none'",
    "worker-src 'none'",
    "frame-ancestors 'none'",
    "base-uri 'none'",
    "form-action 'self'",
  ];
  if (https) directives.push("upgrade-insecure-requests");
  return directives.join("; ");
}

// Every powerful feature off. Only features current Chromium recognises (unknown names log console errors).
export const PERMISSIONS_POLICY = [
  "accelerometer=()", "autoplay=()", "browsing-topics=()",
  "camera=()", "display-capture=()", "encrypted-media=()", "fullscreen=()", "gamepad=()", "geolocation=()",
  "gyroscope=()", "hid=()", "identity-credentials-get=()", "idle-detection=()", "interest-cohort=()",
  "local-fonts=()", "magnetometer=()", "microphone=()", "midi=()", "otp-credentials=()", "payment=()",
  "picture-in-picture=()", "publickey-credentials-create=()", "publickey-credentials-get=()", "screen-wake-lock=()",
  "serial=()", "storage-access=()", "usb=()", "window-management=()", "xr-spatial-tracking=()",
].join(", ");

/** Applies the hardening headers to any response (pages, redirects, errors, static assets, denials). */
export function hardenResponse(response: Response, opts: { nonce: string; https: boolean }): Response {
  const out = new Response(response.body, response);
  const h = out.headers;
  h.set("Content-Security-Policy", contentSecurityPolicy(opts.nonce, opts.https));
  h.set("X-Frame-Options", "DENY");
  h.set("X-Content-Type-Options", "nosniff");
  h.set("Referrer-Policy", "no-referrer");
  h.set("Permissions-Policy", PERMISSIONS_POLICY);
  h.set("Cross-Origin-Opener-Policy", "same-origin");
  h.set("Cross-Origin-Resource-Policy", "same-origin");
  h.set("X-Robots-Tag", "noindex, nofollow, noarchive");
  // Protected content, assets included, is never stored: after logout or revocation nothing can be
  // reused from the browser cache without passing the gate again.
  h.set("Cache-Control", "private, no-store");
  if (opts.https) h.set("Strict-Transport-Security", "max-age=31536000");
  h.delete("X-Powered-By");
  h.delete("Server");
  h.append("Vary", "Cf-Access-Jwt-Assertion");
  return out;
}

export function denial(status: 403 | 404 | 405 | 503, nonce: string, https: boolean): Response {
  const text = {
    403: "Private review. Sign in with an approved Cloudflare Access identity.",
    404: "This deployment is Family-only.",
    405: "Method not allowed.",
    503: "Private review is not configured. Access is denied.",
  }[status];
  return hardenResponse(new Response(text, { status, headers: { "content-type": "text/plain; charset=utf-8", ...(status === 405 ? { allow: "GET, HEAD" } : {}) } }), { nonce, https });
}
