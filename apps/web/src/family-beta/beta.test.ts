// @vitest-environment node
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";
import { publicBetaRouteAllowed } from "./routes";

const web = join(__dirname, "..", "..");
const code = (f: string) => readFileSync(f, "utf8").replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, "");
const walk = (dir: string): string[] => readdirSync(dir).flatMap(n => statSync(join(dir, n)).isDirectory() ? walk(join(dir, n)) : [join(dir, n)]);

describe("public Family beta: routes", () => {
  it("allows the Family routes, their RSC payloads and /beta only", () => {
    for (const p of ["/", "/beta", "/beta.rsc", "/try", "/try/home", "/try/home.rsc", "/try/learn/c-save", "/try/explore/real/apple/price"]) expect(publicBetaRouteAllowed(p), p).toBe(true);
    for (const p of ["/worlds-fair", "/beta/", "/beta/x", "/BETA", "/start", "/parent/sign-in", "/_next/image", "/try/learn/nope", "/api/x", "/wrangler.json"]) expect(publicBetaRouteAllowed(p), p).toBe(false);
  });
});

describe("public Family beta: app tree", () => {
  const canonicalTry = walk(join(web, "src/app/try")).filter(f => /\/(page|layout)\.tsx$/.test(f)).map(f => relative(join(web, "src/app"), f)).sort();
  const betaFiles = walk(join(web, "src/family-beta/app"));
  const betaTry = betaFiles.filter(f => f.includes("/app/try/")).map(f => relative(join(web, "src/family-beta/app"), f)).sort();
  it("mirrors every Family /try page and layout as a pure re-export (no new UX in the product pages)", () => {
    expect(betaTry).toEqual(canonicalTry);
    for (const f of betaTry) {
      const mod = `@/app/${f.replace(/\.tsx$/, "")}`;
      expect(readFileSync(join(web, "src/family-beta/app", f), "utf8")).toBe(`export * from "${mod}";\nexport { default } from "${mod}";\n`);
    }
  });
  it("adds only the root files and the /beta disclosure page", () => {
    const other = betaFiles.filter(f => !f.includes("/app/try/")).map(f => relative(join(web, "src/family-beta/app"), f)).sort();
    expect(other).toEqual(["beta/page.tsx", "error.tsx", "icon.svg", "layout.tsx", "not-found.tsx", "page.tsx"]);
  });
  it("imports no canonical store, backend, shell, World's Fair or private-staging gate code", () => {
    const forbidden = /@\/(state|services|hooks\/data|mocks\/family)|components\/(shell|site-header)|worlds-fair|@\/app\/(layout|page)"|checkAccess|family-staging\/(app|worker)/;
    for (const f of [...betaFiles.filter(f => /\.tsx?$/.test(f)), join(web, "src/family-beta/worker.ts"), join(web, "src/family-beta/routes.ts")]) {
      expect(code(f), f).not.toMatch(forbidden);
    }
  });
  it("every page ends with the beta notice and the landing page starts with it, and the notice states the simulation and privacy facts", () => {
    expect(readFileSync(join(web, "src/family-beta/app/layout.tsx"), "utf8")).toMatch(/<FamilyBetaNotice placement="end" \/>/);
    expect(readFileSync(join(web, "src/family-beta/app/page.tsx"), "utf8")).toMatch(/<FamilyBetaNotice placement="top" \/>/);
    const notice = readFileSync(join(web, "src/components/family-beta-notice.tsx"), "utf8");
    for (const t of ["Public beta", "pretend money", "invented prices", "Parent view is simulated", "not a real", "No accounts, no tracking"]) expect(notice).toContain(t);
  });
  it("the private staging gate and its Worker are unchanged by the beta (the beta Worker imports only header helpers)", () => {
    const worker = code(join(web, "src/family-beta/worker.ts"));
    expect(worker).toMatch(/import \{ contentSecurityPolicy, hardenResponse, httpsRedirectTarget, newNonce \} from "@\/family-staging\/access-gate";/);
    expect(worker).not.toMatch(/checkAccess|cf-access-jwt-assertion"\)\s*\)|CRESCO_ACCESS/);
  });
});
