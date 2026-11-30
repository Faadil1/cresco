# Public Family beta readiness: `cresco-family-beta` on workers.dev (not deployed)

**Verdict: `READY_FOR_PUBLIC_BETA_REVIEW`** — the release candidate is ready for review. It is **not** ready to deploy until the pre-deployment blockers below are closed. Nothing was deployed, no Cloudflare resource was created or changed, nothing was merged, nothing was spent. No recruitment of minors and no research data collection are part of this work.

| | |
|---|---|
| Founder decision | Skip private staging; prepare a public, no-login educational beta. |
| Based on | F16 candidate `61937ddf42407c1abbbbc627117da5e56f618718` (draft PR #140, unchanged by this work). |
| **Candidate SHA** | **`520350ac489c87b447059c525cc13c114c9dc5ba`** (branch `f17-family-public-beta`). |
| **Beta artifact** (built at `520350a`, clean tree, Linux, Node v22.23.5) | **`sha256 9b2c5915bc62d61dfcba295a7882afe1de44aeb53754cd382fde0cb71d58dc11`**, 296 files (dist/client + dist/server). Every rebuild has a new hash (vinext random build ID): build once, record, verify, do not rebuild. |
| Worker / hostname | **new** `cresco-family-beta` → `https://cresco-family-beta.faadil-casecraft.workers.dev` (the workers.dev name follows the Worker name and the account subdomain). |
| Worker-name availability | **NOT_VERIFIED** — no Cloudflare account access in this session (the read-only inventory reports `NOT_VERIFIED`; the sandbox network also blocks the public URL). Blocker B1. |

## Windows revalidation and dry-run tooling correction

**Founder's Windows evidence (REPORTED; Dell OptiPlex):**
- Candidate `520350a` built to Windows artifact `sha256 193884717bbd40f5356f6905605f227ac431a0fb436866872d86c5abee2a63b4`, 296 files; 34/34 build checks passed.
- WebKit and Chromium security tests: 84 passed, 7 skipped, 0 failed. All 24 lessons and the financial and parental safeguards passed.
- The artifact verified before and after the browser tests and after the dry run.
- `wrangler deploy --dry-run` exited 0: 181 modules, 83 assets, 447.85 KiB gzip, no unexpected bindings, secrets or source maps.

**The one failure was in the checking tool, not the artifact.** `scripts/family-beta-deploy-dry-run.mjs` compared the asset paths Wrangler reports as ignored against `.vite/manifest.json`, but on Windows Wrangler prints `.vite\manifest.json`. That gave `BETA_DRY_RUN_FAILED (1)`.

**Correction (tooling only), commit `fb1556868cb920bcba3b32b29998bb53d31610c4`:**

| File | Change |
|---|---|
| `apps/web/scripts/family-dry-run-paths.mjs` (new, 28 lines) | Pure helpers. Each reported path has `\` replaced by `/` and a leading `./` or `/` dropped *before* comparison. `sameSortedList` is a strict comparison: same count, same items, duplicates kept. The frozen expected list is `.assetsignore`, `.vite`, `.vite/manifest.json`, `_headers`. |
| `apps/web/scripts/family-beta-deploy-dry-run.mjs` | Uses the helpers for the ignored-asset list and the module table. Adds an optional `--web <apps/web of the artifact checkout>`. Every other check is unchanged. |
| `apps/web/src/family-beta/dry-run-paths.test.ts` (new) | 18 regression tests covering both separator styles. Exact lists are accepted. A missing, additional, duplicated, renamed or differently-cased path is rejected, as is output with no ignore lines. |

Not changed: product pages, components, UI, lessons, financial or parental logic, Worker configuration, headers, the rate limiter, dependencies, lockfiles, CI, the Windows guard, and `verify-family-beta-artifact.mjs` (same git blob `f1124ace…` at `520350a` and `fb15568`).

**Private-staging dry-run script, same portability issue (documented only).** `apps/web/scripts/family-staging-deploy-dry-run.mjs` (PR #140, line 59) has the identical unnormalized comparison and would fail the same way on Windows. It was **not modified**, so PR #140 stays as reviewed. Apply the same helper there before any Windows dry run of the staging artifact.

**Artifact preservation: no rebuild is needed.** The dry-run checker is not part of the artifact; the digest covers only `dist/client` and `dist/server`. The verifier requires the checked-out commit to equal the manifest's commit (`520350a`) and the tree to be clean, so the founder's artifact checkout stays exactly as it is. The corrected tool runs from a **separate git worktree** at `fb15568`, and `--web` points it at the untouched artifact checkout. That checkout's own (unchanged) verifier, `dist` and Wrangler are used. The manifest is not touched, and provenance is still `520350a`.

Observed in this session with a Linux build of `520350a` (artifact `8e2ff0dc…2ff6`):
- `BETA_DRY_RUN_PASSED`, with the verifier passing before and after.
- With a wrong artifact hash: `BETA_DRY_RUN_FAILED (2)`.
- `--web` given without a path is refused.

A Windows run of the corrected tool is the founder's revalidation step below. A rebuild would be required only if the artifact checkout were no longer clean at `520350a` or the recorded hash no longer verified. In that case, repeat the full beta browser run (`playwright.family-beta.config.mjs`, WebKit included), the verifier and the dry run on the new artifact.

### Windows PowerShell revalidation (no rebuild; the artifact checkout stays at `520350a`)

```powershell
# 1. In the EXISTING artifact checkout (the repository root that holds apps\web\dist), confirm it is untouched:
cd <artifact checkout>
git rev-parse HEAD                                    # must print 520350ac489c87b447059c525cc13c114c9dc5ba
git status --porcelain -- apps/web ":(exclude)apps/web/dist"   # must print nothing
node apps\web\scripts\verify-family-beta-artifact.mjs 520350ac489c87b447059c525cc13c114c9dc5ba 193884717bbd40f5356f6905605f227ac431a0fb436866872d86c5abee2a63b4

# 2. Separate worktree with the corrected tool (does not change the artifact checkout's HEAD or files):
git fetch origin f17-family-public-beta
git worktree add --detach ..\cresco-f17-tooling fb1556868cb920bcba3b32b29998bb53d31610c4
git -C ..\cresco-f17-tooling rev-parse HEAD:apps/web/scripts/family-beta-deploy-dry-run.mjs   # e4d330c40394d10eaee96d8bd30d3bfe1308226b
git -C ..\cresco-f17-tooling rev-parse HEAD:apps/web/scripts/family-dry-run-paths.mjs         # 8cb1723111c47a3d211600ea00341c94db7fd133

# 3. Corrected dry run against the untouched Windows artifact (deploys nothing; no credentials):
node ..\cresco-f17-tooling\apps\web\scripts\family-beta-deploy-dry-run.mjs --web "$PWD\apps\web" 520350ac489c87b447059c525cc13c114c9dc5ba 193884717bbd40f5356f6905605f227ac431a0fb436866872d86c5abee2a63b4
# expect: PASS artifact verifier before ... PASS wrangler ignores exactly .assetsignore, .vite, .vite/manifest.json, _headers ...
#         PASS artifact verifier after ... BETA_DRY_RUN_PASSED (nothing deployed)

# 4. Optional: the regression tests on Windows, from the tooling worktree (needs its own npm ci):
cd ..\cresco-f17-tooling\apps\web; npm ci; npx vitest run src/family-beta/dry-run-paths.test.ts

# 5. Clean up the tooling worktree afterwards (the artifact checkout is unaffected):
cd <artifact checkout>; git worktree remove ..\cresco-f17-tooling
```

### Operational requirements before deployment

| Requirement | Status |
|---|---|
| Worker-name availability (`cresco-family-beta`) | REPORTED by the founder: no existing project of that name. Re-check right before deploying. |
| Rate-limit namespace `1701` collision check | **Open.** No other configuration in this repository uses it. Check the bindings of every existing Worker on the account (the original Cresco, NOVA, Florallis and any others). A collision would only share the per-client counter (throttling), not data or billing. |
| $1 USD budget alert | REPORTED as being configured; **confirm it is active.** It notifies but does not stop the Worker; the kill switch is in the deployment section. |
| Founder acceptance of residual usage-based charges | **Open.** Cloudflare has no hard cap; included usage and overage rates are in the Cost section. |
| Public disclosure and privacy approval | **Open.** Founder sign-off on the notice, `/beta`, the frozen landing FAQ (including "What if Cresco later supports real assets?") and `noindex`. |
| Independent targeted release review | **Open.** All reviews so far were by the authoring session; the founder's Windows run is independent evidence for build, tests and dry run. |
| Explicit deployment authorization | **Open.** No deployment until the founder authorizes it in writing. |
| Windows revalidation of the corrected dry run | **Open.** Steps above. |

## What the beta is

The F16 Family-only artifact (same pruned app tree, same isolation and HTTP hardening, same pilot configuration: hypothetical prices only, no chart, outside sources as text, no backend), served publicly by a **separate** Worker with **no** Cloudflare Access and no login, plus disclosures. The private staging gate (`src/family-staging/access-gate.ts` `checkAccess`), its Worker, config and scripts are unchanged; the beta Worker imports only the header helpers from that module.

| Area | Files |
|---|---|
| Beta app tree | `src/family-beta/app/**`: every `/try` page and layout as the same two-line re-export of the canonical module (unit-tested), the Family home, the staging root layout + beta notice, `/beta` disclosure page |
| Disclosure | `src/components/family-beta-notice.tsx` (landing: top of page; every other page: end of page, clear of the phone navigation), `src/family-beta/app/beta/page.tsx` |
| Public Worker | `src/family-beta/worker.ts`, `src/family-beta/routes.ts` |
| Config | `wrangler.family-beta.jsonc`; `vite.config.ts` (beta branch only) |
| Build / verify / dry run | `scripts/build-family-beta.mjs`, `assert-family-beta-build.mjs`, `verify-family-beta-artifact.mjs`, `family-beta-deploy-dry-run.mjs`; Step 0 inventory (`family-staging-cloudflare-inventory.mjs`) now takes `CRESCO_WORKER_NAME` and a workers.dev hostname |
| Tests | `src/family-beta/beta.test.ts`, `e2e/family-beta-public.spec.mjs`, `playwright.family-beta.config.mjs`, `scripts/serve-family-beta-review.mjs` |

**Disclosure placement (design decision for review).** A notice bar at the top of every page pushed the frozen first-screen layout down on phones and failed 7 existing product tests (key controls no longer visible without scrolling). The tests were not weakened. Instead the landing page (the public entry point) starts with the notice, every page ends with it, and `/beta` holds the full text; the app's existing labels ("pretend credits only", "invented, not a real price") remain on every screen. If the founder prefers a top bar on every page, the frozen phone layout must be revisited first.

Notice text: *Public beta · An educational simulation with pretend money and invented prices · The Parent view is simulated, not a real parent sign-in · No accounts, no tracking, nothing saved after you close the tab · About this beta.*

## Public-release security review

| Topic | Design | Evidence (local, OBSERVED unless stated) |
|---|---|---|
| Application isolation | Same pruned Family tree as F16; route table = 24 Family routes + `/beta`; no canonical, World's Fair, Solana, backend or staging-gate code | 34/34 build checks: 7 bundled packages (React, vinext, lucide, scheduler), no forbidden source/package/marker, every server import resolves, `cdn-cgi/access` absent. 30 closed and 10 traversal paths → 404/400. 55 pages crawled: no internal link leads to a 404. |
| HTTP hardening | F16 `hardenResponse` on every Worker response: nonce CSP (no `unsafe-inline`/`unsafe-eval` scripts), `frame-ancestors 'none'`, `X-Frame-Options: DENY`, nosniff, `no-referrer`, Permissions-Policy all off, COOP/CORP, `noindex`, `private, no-store`, HSTS + `upgrade-insecure-requests` over HTTPS; 308 for plain HTTP | 20 public pages: full header set, nonce on every script; HSTS on the hosted simulation; 0 CSP violations in a browser journey. |
| Static assets | Hashed `/_next/static/*` and `/icon.svg` served by the asset platform (not billed as Worker requests) with `_headers`: nosniff, DENY, CORP, `default-src 'none'; frame-ancestors 'none'`, HSTS, noindex, `public, max-age=31536000, immutable`. Everything else (incl. `vinext-client-entry-manifest.json`) runs the Worker → 404. | Every client asset: 200 with those headers, no canonical/Solana markers. Build files (`/wrangler.json`, `/.vite/manifest.json`, `/_headers`, `/.assetsignore`, `/vinext-client-entry-manifest.json`) → 404. |
| Authentication | None by design. No login, accounts, invitations or Access. Parent controls are part of the simulation and are disclosed as such. | Disclosure text checked in unit and browser tests. |
| Personal data | No forms asking for personal details, no cookies, no analytics/tracking, no outbound requests, state in tab memory only (vinext keeps tab-scoped navigation state in `sessionStorage`). The Worker strips incoming cookies before rendering. | After a 9-page journey: `document.cookie` empty, `localStorage` 0, IndexedDB 0, service workers 0, context cookies none, zero requests off-site; no `Set-Cookie` on any response. |
| Shared workers.dev site | `workers.dev` is a public suffix, so every Worker under `faadil-casecraft.workers.dev` is **same-site** with the beta. The beta sets no cookies, ignores and strips cookies, allows `connect-src 'self'` only, and sends COOP/CORP `same-origin`, so sibling Workers' cookies are never read and the beta cannot call them. Siblings are untouched. | Code + header tests. Note for the owner: a sibling Worker that sets cookies with `Domain=faadil-casecraft.workers.dev` would have them sent by browsers to the beta (which discards them). |
| Abuse resistance | GET/HEAD only (405); closed allowlist; no server state, storage or outbound calls; per-client rate limit 300 Worker requests/60 s (Workers Rate Limiting binding keyed on `cf-connecting-ip`, counters only, nothing stored by the app) → 429 + `Retry-After: 60`; missing limiter on a hosted request → 503 (fail closed); CPU cap `limits.cpu_ms = 100`; Cloudflare's platform DDoS protection applies to workers.dev. | Hosted simulation: one client gets exactly 300 then 429 (hardened); another client unaffected. Loopback (tests) is not limited. |
| CPU | Cap 100 ms/request. | Local wall time (not Cloudflare CPU) for 35 server-rendered pages: median 15 ms, p90 22 ms, max 30 ms. **Hosted CPU NOT_VERIFIED** (check the Worker's CPU metrics after deploy). |
| Indexing | `X-Robots-Tag: noindex, nofollow, noarchive` (inherited from F16). The beta is reachable by link but not indexed. Remove only by an explicit founder decision. | Header tests. |

## Cost (Workers Paid, already held; no new subscription or domain)

- Static assets: free and unmetered. A typical 11-screen visit made 516 requests, of which **79 reached the Worker** (mostly navigation prefetches), so about 7 billable requests per screen.
- Workers Paid includes 10 M requests and 30 M CPU-ms per month (published pricing; verify on the account). That covers roughly 125,000 such visits per month by request count.
- Beyond the inclusion: about $0.30 per additional million requests and $0.02 per additional million CPU-ms. At about 15 ms per request, abusive traffic costs roughly **$0.60 per million** Worker requests beyond the included amount.
- The rate limit bounds a single client, not a distributed flood. **Cloudflare has no hard spending cap for Workers.** Blocker B3: the founder must accept this usage-based exposure and set a usage notification before going live.
- The rate limiter's `namespace_id` (`1701`) must not be reused by another Worker on the account (NOVA, Florallis, …); a shared id would share counters. Blocker B1 covers checking this.

## Pre-deployment blockers (must close before any deploy)

1. **B1 — Step 0 read-only inventory NOT_VERIFIED.** Confirm on the account:
   - the account identity;
   - that Workers Paid is active;
   - the workers.dev subdomain is `faadil-casecraft`;
   - that **`cresco-family-beta` does not exist yet**;
   - the existing Workers to leave untouched, including the original Cresco, NOVA and Florallis;
   - that no rate-limit namespace `1701` is in use.

   Command below.
2. **B2 — Independent public-release review** of `520350a`. All reviews so far were done by the authoring session.
3. **B3 — Cost acceptance.** The founder accepts the usage-based overage exposure (no hard cap) and sets **Notifications → Usage-based billing** for Workers. Budget authorization for overage is not given in this task.
4. **B4 — Public-facing policy sign-off.** The founder (or counsel) approves:
   - the disclosure and privacy wording;
   - that a public site reachable by children collects no personal data;
   - the frozen landing copy that mentions "Solana" and "Devnet" technical demonstrations;
   - real company names used as learning examples;
   - the use of `noindex`.
5. **B5 — Device coverage.** WebKit (iPhone Safari), Windows and physical-device checks were not run here.

Not blockers, but checked right after deploy: hosted CPU, the rate limiter, and the headers on the real hostname.

## Deployment commands (only after B1–B4 are closed and the deployment is explicitly authorized)

```bash
git clone https://github.com/Faadil1/cresco && cd cresco && git checkout 520350ac489c87b447059c525cc13c114c9dc5ba
cd apps/web && npm ci
npm run build:family-beta                                   # expect 34 PASS and a BETA_ARTIFACT line; record its sha256
node scripts/verify-family-beta-artifact.mjs 520350ac489c87b447059c525cc13c114c9dc5ba <sha256>
node scripts/family-beta-deploy-dry-run.mjs 520350ac489c87b447059c525cc13c114c9dc5ba <sha256>   # BETA_DRY_RUN_PASSED
# Step 0 (read-only token; GET only; prints no emails or token):
CLOUDFLARE_API_TOKEN=<read-only token> CRESCO_WORKER_NAME=cresco-family-beta \
  STAGING_HOSTNAME=cresco-family-beta.faadil-casecraft.workers.dev node scripts/family-staging-cloudflare-inventory.mjs
# must print INVENTORY_COMPLETE with workerNameAvailable: true and hostnameAvailable: true
npx wrangler deploy --config dist/server/wrangler.json    # creates cresco-family-beta on workers.dev; no other Worker is touched
```

Post-deployment checks (record as OBSERVED with time, SHA and hash):

1. `curl -sI https://cresco-family-beta.faadil-casecraft.workers.dev/try` → 200 with the full header set, including HSTS.
2. `/worlds-fair`, `/parent/sign-in` and `/wrangler.json` → 404.
3. A `/_next/static/chunks/*.js` file → 200 with the beta `_headers`.
4. A burst of 310 requests to `/try/home.rsc` from one machine → 429 after 300.
5. The dashboard CPU time for cresco-family-beta stays well under 100 ms, with no 1102 errors.
6. The usage notification is configured.
7. `npx wrangler deployments list` for the original Cresco, NOVA and Florallis Workers shows no change.

**Emergency shutdown** (no instant global stop is promised; propagation is Cloudflare's):
- **Fastest:** dashboard → `cresco-family-beta` → Settings → Domains & Routes → **disable workers.dev**. Equivalent from the CLI: `npx wrangler delete --name cresco-family-beta`.
- **Rollback:** `npx wrangler rollback --name cresco-family-beta`.
- None of these touches other Workers.

## Evidence matrix (`520350a` unless stated)

| # | Check | Result | Kind |
|---|---|---|---|
| 1 | Beta clean build + 34 checks (`npm run build:family-beta`) | 34 PASS, `sha256 9b2c5915…dc11`, 296 files; `f17-public-beta-evidence/beta-build-checks.txt` | OBSERVED |
| 2 | Unmodified `wrangler deploy --dry-run` (`scripts/family-beta-deploy-dry-run.mjs`) | `BETA_DRY_RUN_PASSED`: verifier before and after; 181 modules = artifact server modules; 83 assets; bindings exactly `ASSETS` + `PUBLIC_RATE_LIMITER`; no variables, secrets, maps or key material; 447 KiB gzip; `beta-dry-run.txt` | OBSERVED |
| 3 | Beta browser run (`FAMILY_PILOT_BUILD=1 npx playwright test -c playwright.family-beta.config.mjs`) | **158 passed, 0 failed**, 4 skipped by design (2 phone-only on desktop, 2 normal-build-only). Includes the full existing Family suite (24 lessons, Real Companies journey, ledger, Parent/My Key, guards; strict no-external-request checks) on phone emulation and desktop Chromium, plus 8 exposure/abuse/disclosure tests; `beta-playwright.txt` | OBSERVED |
| 4 | Artifact unchanged after the browser run | `BETA_ARTIFACT_VERIFIED` | OBSERVED |
| 5 | Unit tests (`npx vitest run`) / typecheck / lint | 310 passed (39 files); 0 type errors; 3 pre-existing lint warnings | OBSERVED |
| 6 | Rate limit, CPU wall time, crawl, request accounting (session probes) | 300 then 429; median 15 ms; 55 pages, no broken internal links; 79 of 516 requests reach the Worker | OBSERVED (local) |
| 7 | Private staging unaffected | staging build 32 PASS; `STAGING_DRY_RUN_PASSED`; staging security suite 130 passed; gate/worker/config/scripts identical to `61937dd` | OBSERVED |
| 8 | Pilot, normal public, canonical builds, root tests | pilot verified + 68 passed; public 66 passed; Next and vinext builds succeed; 286 root tests passed; existing Worker configs, `src/app`, `src/lib`, CI and the Windows guard unchanged since `61937dd` | OBSERVED |
| 9 | Worker-name availability / Step 0 inventory | NOT_VERIFIED (no account access) | NOT_RUN |
| 10 | Hosted CPU, real headers, real rate limiting, DDoS behaviour, billing | not run (no deployment) | NOT_RUN |
| 11 | WebKit, Windows, physical devices; formal WCAG audit; independent review | not run | NOT_RUN |
