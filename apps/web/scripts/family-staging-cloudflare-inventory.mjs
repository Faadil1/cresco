#!/usr/bin/env node
// F16 deployment Step 0: READ-ONLY Cloudflare account inventory, required before any resource is
// created. It sends only HTTP GET requests to https://api.cloudflare.com/client/v4, changes nothing,
// stores nothing, never prints the token, email addresses or Access policy contents.
//
// Inputs (environment only; nothing is written to the repository):
//   CLOUDFLARE_API_TOKEN   a token with READ permissions only: Account Settings Read, Workers Scripts
//                          Read, Zone Read, DNS Read, Workers Routes Read, Access: Apps and Policies
//                          Read, Access: Organizations Read, Billing Read.
//   CLOUDFLARE_ACCOUNT_ID  optional when the token sees exactly one account.
//   STAGING_HOSTNAME       the proposed hostname (a zone hostname, or <worker>.<subdomain>.workers.dev).
//   CRESCO_WORKER_NAME     the proposed Worker name (default cresco-family-staging; public beta: cresco-family-beta).
// Output: a JSON report and one verdict line. Without a token it prints NOT_VERIFIED and exits 2.
// Usage: CLOUDFLARE_API_TOKEN=… STAGING_HOSTNAME=… node scripts/family-staging-cloudflare-inventory.mjs
import { pathToFileURL } from "node:url";

export const API = "https://api.cloudflare.com/client/v4";
export const DEFAULT_WORKER_NAME = "cresco-family-staging";
const EXISTING_WORKERS = ["cresco", "cresco-family-web", "cresco-family-api", "cresco-api-stocklana"];

/** GET-only Cloudflare API client. Any other method, host or path shape is refused. */
export function readOnlyClient(token, fetcher = fetch) {
  return async function get(path) {
    if (!/^\/[a-z0-9_/.?=&%:-]+$/i.test(path)) throw new Error("INVENTORY_PATH_REFUSED");
    const res = await fetcher(`${API}${path}`, { method: "GET", headers: { authorization: `Bearer ${token}`, accept: "application/json" } });
    let body = null;
    try { body = await res.json(); } catch { /* non-JSON */ }
    return { status: res.status, ok: res.ok && body?.success !== false, result: body?.result ?? null, errors: (body?.errors ?? []).map(e => e.code) };
  };
}

/** Removes anything that looks like an email address from a value before it is printed. */
export function redact(value) {
  return JSON.parse(JSON.stringify(value, (_, v) => (typeof v === "string" && /@/.test(v) ? "[redacted]" : v)));
}

export async function inventory({ token, accountId, hostname, workerName = DEFAULT_WORKER_NAME, fetcher = fetch }) {
  const report = { readOnly: true, method: "GET only", workerName, findings: {}, verdicts: {}, notVerified: [] };
  if (!token) {
    report.verdicts.overall = "NOT_VERIFIED";
    report.notVerified.push("no CLOUDFLARE_API_TOKEN provided: account, plan, zones, hostname, Worker name and Access configuration are NOT_VERIFIED");
    return report;
  }
  const get = readOnlyClient(token, fetcher);
  const note = (key, r) => { if (!r.ok) report.notVerified.push(`${key}: HTTP ${r.status}${r.errors.length ? " errors " + r.errors.join(",") : ""}`); return r.ok; };

  const verify = await get("/user/tokens/verify");
  report.findings.token = note("token", verify) ? { status: verify.result?.status } : null;
  const accounts = await get("/accounts?per_page=50");
  if (!note("accounts", accounts)) { report.verdicts.overall = "NOT_VERIFIED"; return report; }
  const account = accountId ? accounts.result.find(a => a.id === accountId) : accounts.result.length === 1 ? accounts.result[0] : null;
  if (!account) {
    report.notVerified.push(`account: ${accounts.result.length} accounts visible; set CLOUDFLARE_ACCOUNT_ID`);
    report.verdicts.overall = "NOT_VERIFIED";
    return report;
  }
  report.findings.account = { id: account.id, name: account.name, type: account.type ?? null };
  const A = `/accounts/${account.id}`;

  const subs = await get(`${A}/subscriptions`);
  if (note("subscriptions", subs)) {
    report.findings.subscriptions = subs.result.map(s => ({ product: s.product?.name ?? s.rate_plan?.id ?? null, ratePlan: s.rate_plan?.public_name ?? s.rate_plan?.id ?? null, price: s.price ?? null, frequency: s.frequency ?? null, state: s.state ?? null }));
    report.findings.workersPaid = subs.result.some(s => /workers/i.test(`${s.rate_plan?.id} ${s.rate_plan?.public_name} ${s.product?.name}`) && Number(s.price ?? 0) > 0);
  }
  const scripts = await get(`${A}/workers/scripts`);
  if (note("workers scripts", scripts)) {
    const names = scripts.result.map(s => s.id);
    report.findings.workers = { count: names.length, names, existingProtected: EXISTING_WORKERS.filter(n => names.includes(n)) };
    report.verdicts.workerNameAvailable = !names.includes(workerName);
  }
  const sub = await get(`${A}/workers/subdomain`);
  if (note("workers.dev subdomain", sub)) report.findings.workersDevSubdomain = sub.result?.subdomain ?? null;
  const domains = await get(`${A}/workers/domains`);
  if (note("workers custom domains", domains)) report.findings.workerCustomDomains = domains.result.map(d => ({ hostname: d.hostname, service: d.service }));

  const zones = await get(`/zones?account.id=${account.id}&per_page=50`);
  if (note("zones", zones)) {
    report.findings.zones = zones.result.map(z => ({ name: z.name, status: z.status, plan: z.plan?.name ?? null }));
    if (hostname && hostname.toLowerCase().endsWith(".workers.dev")) {
      // workers.dev: the hostname is <worker>.<account subdomain>.workers.dev; it is free exactly when the name is.
      const host = hostname.toLowerCase();
      const expected = report.findings.workersDevSubdomain ? `${workerName}.${report.findings.workersDevSubdomain}.workers.dev` : null;
      report.findings.hostname = { hostname: host, workersDev: true, expected };
      report.verdicts.hostnameAvailable = expected === host && report.verdicts.workerNameAvailable === true;
      if (expected !== host) report.notVerified.push(`hostname: ${host} is not ${expected ?? "<unknown subdomain>"}`);
    } else if (hostname) {
      const host = hostname.toLowerCase();
      const zone = zones.result.filter(z => host === z.name || host.endsWith(`.${z.name}`)).sort((a, b) => b.name.length - a.name.length)[0];
      report.findings.hostname = { hostname: host, zone: zone?.name ?? null, zonePlan: zone?.plan?.name ?? null };
      if (zone) {
        const dns = await get(`/zones/${zone.id}/dns_records?name=${encodeURIComponent(host)}`);
        const routes = await get(`/zones/${zone.id}/workers/routes`);
        const dnsCount = note("dns records", dns) ? dns.result.length : null;
        const routeHits = note("workers routes", routes) ? routes.result.filter(r => String(r.pattern).toLowerCase().includes(host)).map(r => ({ pattern: r.pattern, script: r.script })) : null;
        const domainHit = (report.findings.workerCustomDomains ?? []).filter(d => d.hostname === host);
        Object.assign(report.findings.hostname, { dnsRecords: dnsCount, workerRoutes: routeHits, workerCustomDomain: domainHit });
        report.verdicts.hostnameAvailable = dnsCount === 0 && routeHits?.length === 0 && domainHit.length === 0;
      } else {
        report.verdicts.hostnameAvailable = false;
        report.notVerified.push("hostname: no zone in this account covers it (a custom hostname needs a zone on Cloudflare; buying a domain is a cost)");
      }
    }
  }
  const org = await get(`${A}/access/organizations`);
  if (note("access organization", org)) report.findings.accessTeam = org.result ? { authDomain: org.result.auth_domain ?? null, name: org.result.name ?? null } : null;
  const apps = await get(`${A}/access/apps`);
  if (note("access applications", apps)) {
    report.findings.accessApps = apps.result.map(a => ({ name: a.name, type: a.type, domain: a.domain ?? null, sessionDuration: a.session_duration ?? null }));
    if (hostname) report.findings.accessAppsForHostname = report.findings.accessApps.filter(a => a.domain && hostname.toLowerCase().startsWith(String(a.domain).toLowerCase().split("/")[0]));
  }
  report.verdicts.overall = report.notVerified.length ? "PARTIAL_NOT_VERIFIED" : "INVENTORY_COMPLETE";
  report.costNotes = [
    "Workers Free: 100,000 requests/day and 10 ms CPU per request; exceeding CPU needs Workers Paid (a cost: stop and ask).",
    "Zero Trust Free: up to 50 users.",
    "Custom hostname on an existing zone: no charge; registering a new domain is a cost (not proposed).",
  ];
  return redact(report);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const report = await inventory({ token: process.env.CLOUDFLARE_API_TOKEN, accountId: process.env.CLOUDFLARE_ACCOUNT_ID, hostname: process.env.STAGING_HOSTNAME, workerName: process.env.CRESCO_WORKER_NAME || DEFAULT_WORKER_NAME });
  console.log(JSON.stringify(report, null, 2));
  console.log(`CLOUDFLARE_INVENTORY ${report.verdicts.overall}`);
  process.exit(report.verdicts.overall === "INVENTORY_COMPLETE" ? 0 : 2);
}
