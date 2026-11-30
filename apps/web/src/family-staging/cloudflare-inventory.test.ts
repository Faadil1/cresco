// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { API, inventory as inventoryScript, readOnlyClient, redact } from "../../scripts/family-staging-cloudflare-inventory.mjs";

const F = (f: unknown) => f as typeof fetch;
const inventory = (o: { token: string; hostname: string; fetcher: unknown; workerName?: string }) => inventoryScript({ accountId: undefined, ...o, fetcher: F(o.fetcher) });
const ok = (result: unknown) => new Response(JSON.stringify({ success: true, result }));
function fakeCloudflare(overrides: Record<string, unknown> = {}) {
  const routes: Record<string, unknown> = {
    "/user/tokens/verify": { status: "active" },
    "/accounts?per_page=50": [{ id: "acc1", name: "someone@example.org's Account", type: "standard" }],
    "/accounts/acc1/subscriptions": [{ product: { name: "Free" }, rate_plan: { id: "free", public_name: "Free" }, price: 0, frequency: "monthly", state: "Paid" }],
    "/accounts/acc1/workers/scripts": [{ id: "cresco" }, { id: "cresco-family-web" }, { id: "cresco-family-api" }],
    "/accounts/acc1/workers/subdomain": { subdomain: "example" },
    "/accounts/acc1/workers/domains": [],
    "/zones?account.id=acc1&per_page=50": [{ id: "z1", name: "example.org", status: "active", plan: { name: "Free Website" } }],
    "/zones/z1/dns_records?name=family-review.example.org": [],
    "/zones/z1/workers/routes": [],
    "/accounts/acc1/access/organizations": { auth_domain: "example-team.cloudflareaccess.com", name: "example" },
    "/accounts/acc1/access/apps": [{ name: "Other", type: "self_hosted", domain: "other.example.org", session_duration: "24h", policies: [{ include: [{ email: { email: "owner@example.org" } }] }] }],
    ...overrides,
  };
  return vi.fn(async (url: string, init?: RequestInit) => {
    expect(init?.method).toBe("GET");
    const path = url.slice(API.length);
    return routes[path] !== undefined ? ok(routes[path]) : new Response(JSON.stringify({ success: false, errors: [{ code: 10000 }] }), { status: 403 });
  });
}

describe("F16 Step 0: read-only Cloudflare inventory", () => {
  it("without a token reports NOT_VERIFIED and makes no request", async () => {
    const fetcher = vi.fn();
    const report = await inventory({ token: "", hostname: "family-review.example.org", fetcher });
    expect(report.verdicts.overall).toBe("NOT_VERIFIED");
    expect(fetcher).not.toHaveBeenCalled();
  });
  it("sends only GET requests to api.cloudflare.com and refuses odd paths", async () => {
    const fetcher = fakeCloudflare();
    await inventory({ token: "t0ken", hostname: "family-review.example.org", fetcher });
    for (const [url, init] of fetcher.mock.calls) {
      expect(String(url).startsWith(`${API}/`)).toBe(true);
      expect((init as RequestInit).method).toBe("GET");
    }
    await expect(readOnlyClient("t", F(fetcher))("/accounts/../x y")).rejects.toThrow("INVENTORY_PATH_REFUSED");
  });
  it("reports Worker-name and hostname availability, plans, zones and the Access team without emails, policies or the token", async () => {
    const report = await inventory({ token: "secret-t0ken", hostname: "family-review.example.org", fetcher: fakeCloudflare() });
    expect(report.verdicts).toMatchObject({ overall: "INVENTORY_COMPLETE", workerNameAvailable: true, hostnameAvailable: true });
    expect(report.findings.workers.existingProtected).toEqual(["cresco", "cresco-family-web", "cresco-family-api"]);
    expect(report.findings.hostname).toMatchObject({ zone: "example.org", zonePlan: "Free Website", dnsRecords: 0 });
    expect(report.findings.accessTeam.authDomain).toBe("example-team.cloudflareaccess.com");
    expect(report.findings.workersPaid).toBe(false);
    const text = JSON.stringify(report);
    expect(text).not.toMatch(/@|secret-t0ken|policies|include/);
  });
  it("flags a taken Worker name or hostname", async () => {
    const report = await inventory({
      token: "t", hostname: "family-review.example.org",
      fetcher: fakeCloudflare({ "/accounts/acc1/workers/scripts": [{ id: "cresco-family-staging" }], "/zones/z1/dns_records?name=family-review.example.org": [{ id: "r" }] }),
    });
    expect(report.verdicts.workerNameAvailable).toBe(false);
    expect(report.verdicts.hostnameAvailable).toBe(false);
  });
  it("a hostname outside every zone, or missing read permissions, is NOT verified (never assumed)", async () => {
    const outside = await inventory({ token: "t", hostname: "review.not-ours.example", fetcher: fakeCloudflare() });
    expect(outside.verdicts.hostnameAvailable).toBe(false);
    expect(outside.verdicts.overall).toBe("PARTIAL_NOT_VERIFIED");
    const denied = await inventory({ token: "t", hostname: "family-review.example.org", fetcher: fakeCloudflare({ "/accounts/acc1/access/apps": undefined }) });
    expect(denied.notVerified.join(" ")).toMatch(/access applications/);
  });
  it("redact removes email-like strings anywhere", () => {
    expect(redact({ a: ["x@y.z", "ok"], b: { c: "name@example.org's Account" } })).toEqual({ a: ["[redacted]", "ok"], b: { c: "[redacted]" } });
  });
  it("public beta: checks the given Worker name and its workers.dev hostname", async () => {
    const free = await inventory({ token: "t", workerName: "cresco-family-beta", hostname: "cresco-family-beta.example.workers.dev", fetcher: fakeCloudflare() });
    expect(free.verdicts).toMatchObject({ workerNameAvailable: true, hostnameAvailable: true });
    const taken = await inventory({ token: "t", workerName: "cresco-family-beta", hostname: "cresco-family-beta.example.workers.dev", fetcher: fakeCloudflare({ "/accounts/acc1/workers/scripts": [{ id: "cresco-family-beta" }] }) });
    expect(taken.verdicts).toMatchObject({ workerNameAvailable: false, hostnameAvailable: false });
    const wrongSub = await inventory({ token: "t", workerName: "cresco-family-beta", hostname: "cresco-family-beta.other.workers.dev", fetcher: fakeCloudflare() });
    expect(wrongSub.verdicts.hostnameAvailable).toBe(false);
  });
});
