import { familyWebRouteAllowed } from "@/lib/family-web-route-guard";

/** Public beta allowlist: the closed Family route set plus /beta (the disclosure page). RSC payloads follow the same list. */
export function publicBetaRouteAllowed(pathname: string): boolean {
  const page = pathname.endsWith(".rsc") ? pathname.slice(0, -4) || "/" : pathname;
  return page === "/beta" || familyWebRouteAllowed(page);
}
