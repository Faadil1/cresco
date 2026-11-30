/**
 * Public Family beta Worker entry (wrangler.family-beta.jsonc). The beta build aliases
 * "vinext/server/fetch-handler" (the configured `main`) to this file.
 *
 * Public and unauthenticated by design: there is no access gate. It reuses, unchanged, the F16
 * header hardening and the closed Family route allowlist; the private staging gate
 * (src/family-staging/access-gate.ts `checkAccess`) is not used and not modified.
 *
 * Hashed build assets (/_next/static/*) and /icon.svg are served by Cloudflare's asset platform
 * before this Worker runs (`run_worker_first` excludes them), with headers from the beta `_headers`
 * file. Every other request passes through here, in this order:
 *   0. Plain HTTP on a non-loopback host -> 308 to HTTPS.
 *   1. Per-client rate limit (Workers Rate Limiting binding, keyed on the connecting IP, never stored
 *      by this code) -> 429. If the binding is missing on a hosted request, fail closed (503) rather
 *      than serve unmetered. Loopback hosts (local tests) are not rate limited.
 *   2. GET and HEAD only -> otherwise 405.
 *   3. Closed path allowlist: the Family routes plus /beta (the disclosure page) -> otherwise 404.
 *   4. The pruned Family-only vinext app (src/family-beta/app) renders with a per-request CSP nonce.
 *   5. F16 security headers on every response, including errors.
 */
import vinext from "virtual:vinext-worker-entry";
import { publicBetaRouteAllowed } from "./routes";
import { contentSecurityPolicy, hardenResponse, httpsRedirectTarget, newNonce } from "@/family-staging/access-gate";

type RateLimiter = { limit(options: { key: string }): Promise<{ success: boolean }> };
type Env = { ASSETS: { fetch(request: Request): Promise<Response> }; PUBLIC_RATE_LIMITER?: RateLimiter };
type Ctx = { waitUntil(promise: Promise<unknown>): void; passThroughOnException?(): void };

const LOOPBACK = new Set(["127.0.0.1", "localhost", "[::1]"]);
const STATIC_ASSET = /^\/_next\/static\/[A-Za-z0-9_-]+(?:\/[A-Za-z0-9_.-]+)*\.(?:js|css|woff2?|svg|png|webp|ico|json)$/;
const MESSAGES = {
  404: "This deployment is Family-only.",
  405: "Method not allowed.",
  429: "Too many requests. Please wait a minute and try again.",
  503: "Temporarily unavailable.",
} as const;

function plain(status: keyof typeof MESSAGES, nonce: string, https: boolean): Response {
  const headers: Record<string, string> = { "content-type": "text/plain; charset=utf-8" };
  if (status === 405) headers.allow = "GET, HEAD";
  if (status === 429) headers["retry-after"] = "60";
  return hardenResponse(new Response(MESSAGES[status], { status, headers }), { nonce, https });
}

const familyBetaWorker = {
  async fetch(request: Request, env: Env, ctx: Ctx): Promise<Response> {
    const nonce = newNonce();
    let url: URL;
    try {
      url = new URL(request.url);
    } catch {
      return plain(404, nonce, true);
    }
    const https = url.protocol === "https:";
    const upgrade = httpsRedirectTarget(url);
    if (upgrade) return hardenResponse(new Response(null, { status: 308, headers: { location: upgrade } }), { nonce, https: false });

    if (!LOOPBACK.has(url.hostname)) {
      if (!env.PUBLIC_RATE_LIMITER) return plain(503, nonce, https);
      const key = request.headers.get("cf-connecting-ip") ?? "unknown";
      try {
        if (!(await env.PUBLIC_RATE_LIMITER.limit({ key })).success) return plain(429, nonce, https);
      } catch {
        return plain(503, nonce, https);
      }
    }

    if (request.method !== "GET" && request.method !== "HEAD") return plain(405, nonce, https);

    const path = url.pathname;
    if (path.includes("..") || path.includes("//") || path.includes("\\") || path.includes("%")) return plain(404, nonce, https);

    if (path.startsWith("/_next/static/")) {
      // Normally answered by the asset platform before the Worker runs; reaches here only if missing.
      if (!STATIC_ASSET.test(path)) return plain(404, nonce, https);
      const asset = await env.ASSETS.fetch(new Request(new URL(path, url), { method: request.method }));
      if (asset.status !== 200) return plain(404, nonce, https);
      return hardenResponse(asset, { nonce, https });
    }

    if (!publicBetaRouteAllowed(path)) return plain(404, nonce, https);

    const headers = new Headers(request.headers);
    headers.delete("cookie");
    headers.delete("cf-access-jwt-assertion");
    headers.set("content-security-policy", contentSecurityPolicy(nonce, https));
    const inner = new Request(request.url, { method: request.method, headers, redirect: "manual" });

    let response: Response;
    try {
      response = await vinext.fetch(inner, env as never, ctx as never);
    } catch {
      return plain(503, nonce, https);
    }
    return hardenResponse(response, { nonce, https });
  },
};

export default familyBetaWorker;
