/**
 * F16 private staging Worker entry (wrangler.family-staging.jsonc, `run_worker_first: true`).
 * The staging build aliases "vinext/server/fetch-handler" (the configured `main`) to this file, so
 * vinext keeps its usual output layout with this gate as the Worker's fetch handler.
 *
 * Every request, including static assets, passes through here, in this order:
 *   0. Plain HTTP on a non-loopback host -> 308 to HTTPS (nothing else is evaluated).
 *   1. Access gate (access-gate.ts): no valid approved-cofounder Access assertion -> 403/503.
 *   2. Method gate: GET and HEAD only (the Family app has no server actions or forms) -> 405.
 *   3. Path gate: hashed build assets under /_next/static/ are served from the asset binding;
 *      everything else must be on the closed Family route allowlist -> otherwise 404.
 *   4. The pruned Family-only vinext app (src/family-staging/app) renders the page with a
 *      per-request CSP nonce.
 *   5. Security headers are applied to every response, including denials and errors.
 */
// The vinext-generated Worker (what "vinext/server/fetch-handler" re-exports in other builds).
import vinext from "virtual:vinext-worker-entry";
import { familyWebRouteAllowed } from "@/lib/family-web-route-guard";
import { checkAccess, contentSecurityPolicy, denial, hardenResponse, httpsRedirectTarget, newNonce, type StagingEnv } from "./access-gate";

type Env = StagingEnv & { ASSETS: { fetch(request: Request): Promise<Response> } };
type Ctx = { waitUntil(promise: Promise<unknown>): void; passThroughOnException?(): void };

const STATIC_ASSET = /^\/_next\/static\/[A-Za-z0-9_-]+(?:\/[A-Za-z0-9_.-]+)*\.(?:js|css|woff2?|svg|png|webp|ico|json)$/;

/** RSC navigation payloads use the page path plus ".rsc"; they follow the same allowlist. */
function pagePath(pathname: string): string {
  return pathname.endsWith(".rsc") ? pathname.slice(0, -4) || "/" : pathname;
}

const familyStagingWorker = {
  async fetch(request: Request, env: Env, ctx: Ctx): Promise<Response> {
    const nonce = newNonce();
    let url: URL;
    try {
      url = new URL(request.url);
    } catch {
      return denial(404, nonce, true);
    }
    const https = url.protocol === "https:";
    // Hosted: plain HTTP never serves anything; it is redirected to HTTPS before any other step.
    // (Loopback hosts are exempt so the local review harness can run without certificates.)
    const upgrade = httpsRedirectTarget(url);
    if (upgrade) return hardenResponse(new Response(null, { status: 308, headers: { location: upgrade } }), { nonce, https: false });

    const access = await checkAccess(request, env);
    if (!access.ok) return denial(access.status, nonce, https);

    if (request.method !== "GET" && request.method !== "HEAD") return denial(405, nonce, https);

    const path = url.pathname;
    if (path.includes("..") || path.includes("//") || path.includes("\\") || path.includes("%")) {
      return denial(404, nonce, https);
    }

    if (path.startsWith("/_next/static/")) {
      if (!STATIC_ASSET.test(path)) return denial(404, nonce, https);
      const asset = await env.ASSETS.fetch(new Request(new URL(path, url), { method: request.method }));
      if (asset.status !== 200) return denial(404, nonce, https);
      return hardenResponse(asset, { nonce, https, immutableAsset: true });
    }

    if (!familyWebRouteAllowed(pagePath(path))) return denial(404, nonce, https);

    const headers = new Headers(request.headers);
    // The app never needs the Access assertion or cookies; do not hand them to the renderer.
    headers.delete("cf-access-jwt-assertion");
    headers.delete("cookie");
    // vinext reads the script nonce from the request CSP header (Next.js convention).
    headers.set("content-security-policy", contentSecurityPolicy(nonce, https));
    const inner = new Request(request.url, { method: request.method, headers, redirect: "manual" });

    let response: Response;
    try {
      response = await vinext.fetch(inner, env as never, ctx as never);
    } catch {
      return denial(503, nonce, https);
    }
    return hardenResponse(response, { nonce, https });
  },
};

export default familyStagingWorker;
