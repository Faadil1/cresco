# F16: production hardening and private staging readiness (issue #139)

**Verdict: `READY_FOR_PRIVATE_STAGING_REVIEW`** for candidate `61937dd`: ready for an independent (third-party) security/isolation audit and the owner's review of the exact SHA, artifact, access plan, cost and rollback. It is **not** a deployment or launch authorization, and the mandatory Step 0 Cloudflare inventory is **NOT_VERIFIED** (no account access in this session), so no Cloudflare write may happen until it is run. Nothing was deployed, no Cloudflare resource was created or changed, nothing was merged, no CI workflow was changed or dispatched.

| | |
|---|---|
| Baseline | `d1e1d67d0029f58e48fe21203d408846eaad5be1` (draft PR #138, unchanged). PR #127 (`9437bf0`) unchanged. |
| Candidate code SHA | **`61937ddf42407c1abbbbc627117da5e56f618718`** (branch `f16-private-staging-hardening`). It supersedes `42fc812`, whose self-audit returned `FIX_BEFORE_STAGING`. Later commits on the branch add documentation and evidence only (`git diff 61937dd HEAD -- apps/web` is empty). |
| Staging artifact (built at `61937dd`, clean tree, Linux, Node v22.23.5) | `sha256 295d172c1120fd7f624db0359d1fd30690f76313aff3108da788a9c1e21c8acd`, 291 files (dist/client + dist/server; digest method in `scripts/family-pilot-artifact.mjs`) |
| Pilot artifact rebuilt at `61937dd` (regression only; the Windows-verified pilot artifact `9be83c7c…` of `d1e1d67` is unaffected) | `sha256 a0ceba4af53e1102fde8f9e647a0c8c0ab6afa9704b89f0e574e1dd17bd3999c`, 477 files |
| Proposed Worker | **new** `cresco-family-staging` (not created) |

Artifact hashes name one build: vinext writes a random build ID, so every rebuild has a new hash (as recorded in `c33408a`). An auditor builds once, records the hash printed by the build, verifies it with `verify-family-staging-artifact.mjs`, and must not rebuild after verifying.

## Remediation of the `42fc812` self-audit (`FIX_BEFORE_STAGING`)

The audit was run by the same assistant session that wrote the work, from a fresh clone and with its own probes; it is not independent. Findings and their status at `61937dd`:

| # | Finding at `42fc812` | Fix in `61937dd` | Evidence (local, OBSERVED) |
|---|---|---|---|
| F1 (P0) | The gate honoured `CRESCO_ACCESS_JWKS` on hosted requests: whoever held the matching private key passed. A local preflight was the only guard. | **Static-key support removed from the deployable Worker.** Keys come only from `<team origin>/cdn-cgi/access/certs`; no variable is read for keys. The local harness is separate: it serves its own key endpoint on `127.0.0.1`, and a `127.0.0.1:<port>` team is accepted only for loopback requests (any hosted name → 503; a hosted Worker also cannot reach loopback). | Unit: attacker key set in `CRESCO_ACCESS_JWKS`/`CRESCO_ACCESS_JWK`/`JWKS` → 403, keys fetched only from the team URL; gate source has one `fetcher(` call and no static-key path. Build check: bundle has no `_JWKS`/`staticJwks`, exactly one certs path. **Runtime, exact artifact:** the review Worker *and* a hosted simulation (`https://family-review.example.org`, real-form team, attacker key set configured, attacker allowlisted) refuse attacker tokens (403); a hosted simulation with a loopback team answers 503 to a valid review token. |
| F2 (P0) | `wrangler deploy --dry-run` failed ("Invalid source map path"): config said `upload_source_maps: true`, maps were deleted. | `upload_source_maps: false`; the staging build generates maps only to inventory them, then deletes every map **and** every trailing `sourceMappingURL` reference. New `scripts/family-staging-deploy-dry-run.mjs`. | The **unmodified** artifact passes `wrangler deploy --dry-run` (same command as D4.3, placeholder vars): 177 modules = every `dist/server` `.js` module, nothing else; 82 assets = client files minus exactly `.assetsignore`, `.vite`, `.vite/manifest.json`, `_headers`; bindings exactly `ASSETS` + the two vars; no maps, secrets, key material or map references; 445 KiB gzip. Verifier passes before and after. |
| F3 | No read-only Cloudflare inventory. | Mandatory **Step 0** (D4) and `scripts/family-staging-cloudflare-inventory.mjs` (GET-only, redacts emails, never prints the token or Access policies). | Unit-tested against a mocked API. **Real inventory: NOT_VERIFIED** (no Cloudflare token in this session; the script prints `CLOUDFLARE_INVENTORY NOT_VERIFIED`). |
| F4 | Hashed assets were `private, max-age=31536000, immutable`: after revocation a cached JS file was still readable. | Every protected response, assets included, is `private, no-store`. | Browser: after revocation, reload, Back and `fetch()` of every previously loaded asset → 403 (was 200 from cache). |
| F5 | No maximum token lifetime; non-numeric `nbf` ignored. | `exp` and `iat` must be positive safe integers (`nbf` too when present); `exp > iat` and `exp − iat ≤ 24 h`. | 13 unit cases + 6 runtime cases (string/fractional/negative/null/huge times, missing `iat`, 24 h + 1 s, 10-year tokens) → 403. |
| F6 | Key-cache limits undocumented. | Documented in D7: a withdrawn signing key is trusted ≤ 10 minutes; a new key id is fetched ≤ every 30 s; the immediate kill switch is deleting the allowlist secret. | Unit test pins the 30 s / 10 min behaviour. |

## What changed (all in `apps/web`, plus these docs)

| Area | Files | Effect on existing configurations |
|---|---|---|
| Family-only app tree | `src/family-staging/app/**` (31 files): every `/try` page and layout as a two-line re-export of the canonical module, a root layout without the canonical `StoreProvider`, `/` rendering `FamilyOnlyHome` directly, the existing `not-found`/`error`/`icon.svg` | None; used only when `CRESCO_FAMILY_STAGING=1` (vinext `appDir`). A unit test fails if the tree stops mirroring `src/app/try` or stops being pure re-exports. |
| Access gate + headers | `src/family-staging/access-gate.ts`, `worker.ts`, `virtual-modules.d.ts` | None (staging Worker only). |
| Worker config | `wrangler.family-staging.jsonc` | New file. |
| Build/verify/deploy readiness | `scripts/build-family-staging.mjs`, `assert-family-staging-build.mjs`, `verify-family-staging-artifact.mjs`, `family-staging-deploy-dry-run.mjs`, `family-staging-preflight.mjs`, `family-staging-cloudflare-inventory.mjs` (Step 0, read-only), `vite.config.ts` (staging branch only), `package.json` (3 new scripts) | Canonical/pilot/public builds take the same path as before. |
| Local review harness + tests | `scripts/serve-family-staging-review.mjs` (separate from the Worker: own key endpoint; review, hosted-simulation and shutdown Workers on the exact artifact), `playwright.family-staging.config.mjs`, `e2e/family-staging-security.spec.mjs`, `src/family-staging/access-gate.test.ts`, `src/family-staging/cloudflare-inventory.test.ts`, `e2e/family-worker-specs.mjs` (+1 export), `playwright.config.mjs` (ignores the staging-only spec) | `playwright.family-public.config.mjs` and all existing specs unchanged. |
| Isolation refactor (no markup change) | `src/components/wordmark.tsx` (Wordmark moved out of `shell.tsx`, which re-exports it), `src/app/root-metadata.ts` (root metadata moved out of `layout.tsx`); three Family components import `Wordmark` from the new module | Same rendered HTML; canonical pages checked (`next start`: `/`, `/home`, `/worlds-fair`, `/how-it-works` render the wordmark). This is what lets Family pages stop importing the canonical shell → store → backend client. |

Not changed: product UX, lessons, ledger, guards, Windows guard/scripts (`family-v3-local-pilot.ps1`, Windows workflows), any `.github/workflows` file, any `wrangler*.jsonc` of an existing Worker, the root backend.

## A. HTTP hardening (staging Worker)

Every response the staging Worker returns — pages, RSC payloads, redirects, 403/404/405/503 denials, renderer errors and static assets — gets (`hardenResponse`):

| Header | Value |
|---|---|
| `Content-Security-Policy` | `default-src 'none'; script-src 'self' 'nonce-<per request>'; style-src 'self' 'nonce-<same>'; style-src-attr 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; manifest-src 'self'; media-src 'none'; object-src 'none'; frame-src 'none'; child-src 'none'; worker-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'` (+ `upgrade-insecure-requests` over HTTPS) |
| `X-Frame-Options` | `DENY` |
| `X-Content-Type-Options` | `nosniff` |
| `Referrer-Policy` | `no-referrer` |
| `Permissions-Policy` | 29 powerful features set to `()` (camera, microphone, geolocation, payment, USB, browsing-topics, …); only names current Chromium recognises |
| `Cross-Origin-Opener-Policy` / `Cross-Origin-Resource-Policy` | `same-origin` / `same-origin` |
| `X-Robots-Tag` | `noindex, nofollow, noarchive` |
| `Cache-Control` | `private, no-store` on everything, hashed `/_next/static/*` assets included (nothing protected is reusable from a browser or shared cache after logout or revocation) |
| `Strict-Transport-Security` | `max-age=31536000` over HTTPS only (no `includeSubDomains`/`preload`: the staging hostname's parent zone is not ours to commit) |

Plain HTTP on any non-loopback hostname is answered `308` to the same HTTPS URL before anything else is evaluated.

**Framework exceptions (documented, minimal):**
1. **Script nonce instead of `'unsafe-inline'`.** vinext reads the nonce from the request's `content-security-policy` header (Next.js convention) and puts it on its bootstrap, RSC payload and `modulepreload` tags. The Worker generates 18 random bytes per request and sets that request header before rendering. `'self'` remains for the hashed chunks loaded by dynamic `import()`. No `'unsafe-eval'`.
2. **`style-src-attr 'unsafe-inline'`.** React `style={…}` props (progress bars, illustration layout) render as style attributes. Attribute styles cannot execute script. `<style>` elements still need the nonce.
3. **`img-src data:`** for inline data images used by illustrations/fonts.
4. **vinext 1.0.1 output layout.** With the access gate as the Worker entry the bundler puts the Worker body in `dist/server/_next/static/worker-entry-*.js`, but vinext writes three generated, import-free modules (`vinext-client-assets.js`, `__vinext_cacheability_manifest.js`, `__vinext_pregenerated_concrete_paths.js`) only beside `dist/server/index.js`. The staging build adds one-line re-export shims beside the chunk (no copied data), and the build check fails if any relative server import does not resolve.

**Observed locally** (exact artifact, wrangler/workerd): every Family page returns the header set and a distinct nonce on every `<script>` tag (19 pages); zero `securitypolicyviolation` events across a browser journey; an injected nonce-less inline script and a `data:` script do not run; the app does not render inside a cross-origin iframe; 403/404/405/308/503 responses carry the same headers. HSTS and `upgrade-insecure-requests` are verified by unit test only: local wrangler terminates TLS in its own proxy and hands the Worker an `http:` URL. **Local headers do not prove hosted security**; the post-deployment checklist re-checks them on the real hostname.

## B. Genuine Family-only artifact

The staging build compiles the pruned tree, so canonical code is absent rather than hidden behind 404s.

| Check (build script, `assert-family-staging-build.mjs`) | Pilot artifact (`build:family-pilot`, unchanged) | Staging artifact |
|---|---|---|
| Server route table patterns | 52 (incl. `/worlds-fair`, `/worlds-fair/desk`, `/parent/*`, `/invest/:ticker`, `/start`, …) | **24**: `/` + the 23 `/try` routes, exactly |
| World's Fair desk / canonical backend / Solana web3 chunks (`desk-ui`, `cresco-backend`, `index.browser.esm`) | 3 present | **0** |
| Bundled npm packages (from source maps, before they are deleted) | includes `@solana/web3.js` and its tree | **6**: `react`, `react-dom`, `react-server-dom-webpack`, `vinext`, `@vitejs/plugin-rsc`, `lucide-react` |
| Bundled app sources | — | 93; none under `src/app/worlds-fair`, `(child)`, `parent`, `invest`, `lesson`, `onboarding`, `start`, `how-it-works`, `family-practice`, canonical `page.tsx`/`layout.tsx`/`manifest.ts`, `src/services`, `src/state`, `src/hooks/data.ts`, `shell`, `site-header`, `family-workspace-entry`, `family-practice-lab`, `src/proxy.ts` |
| Text scan of all 250 remaining text files | — | 0 hits for TradingView (any case), `PublicKey`/`Keypair`/`rpc-websockets`/`jayson`/`stream-json`, World's Fair, `cresco-backend`/`stocklana`/`keys-api`/`faadil-casecraft`/`cresco-family-api`, Solana SDKs, market-data API endpoints, private keys/API-token names |
| Server imports | — | only `node:*` built-ins and `cloudflare:workers`; every relative import resolves inside the artifact (no runtime `node_modules`) |
| Client output | — | only `_next/static/**`, `icon.svg` and vinext's own `_headers`/manifests; `.assetsignore` keeps `.vite`, `.dev.vars`, `wrangler.json` from being uploaded |
| Worker config in artifact | — | name `cresco-family-staging`; `workers_dev:false`, `preview_urls:false`, no routes, no bindings (no KV/D1/R2/DO/services), observability off, access vars empty |

Full output: `docs/family/f16-staging-evidence/build-checks-61937dd.txt` (32 PASS, 0 FAIL). Since `61937dd` the inventory also lists `scheduler` (React's, now visible because client maps are generated for the inventory).

**Runtime route and asset access (browser/HTTP against the artifact):** for an approved identity, 44 canonical, internal and build-output paths are 404 (`/worlds-fair*`, `/parent/*`, `/invest/AAPL`, `/start`, `/manifest.webmanifest`, `/api/*`, `/_next/image`, `/_vinext/*`, `/wrangler.json`, `/index.js`, `/BUILD_ID`, `/vinext-server.json`, `/_headers`, `/.assetsignore`, `/.vite/manifest.json`, `/.dev.vars`, `/.env`, pilot-only chunk names such as `/_next/static/chunks/desk-ui-C4eKj_vH.js`, `/cdn-cgi/access/certs`, …); 23 traversal/encoding/case/slash variants are 400/404 (`/try/../worlds-fair`, `%2e%2e`, `%2f`, `%00`, `\`, `;`, `//`, `/TRY`, trailing slash, `.rsc` tricks, `/_next/static/../../server/index.js`, …); only `GET`/`HEAD` are accepted (others 405); framework-internal request headers (`x-vinext-cacheability-probe`, `x-vinext-prerender-secret`, `x-middleware-subrequest`, `next-router-state-tree`) cannot reach unlisted routes; every client asset (all files under `dist/client/_next/static`) is served hardened and contains no canonical/Solana markers; RSC payloads follow the same allowlist (`/try/home.rsc` 200, `/worlds-fair.rsc` 404).

**Residual shared framework code (explained, not Family-specific):** React/React DOM, the RSC runtime, vinext (including inert code paths that mention `fonts.googleapis.com` for its `next/font/google` shim, which this app does not use; the CSP and the Worker's route gate mean nothing can load it), `lucide-react` icons. Family copy text mentions "Solana"/"Devnet" in two existing FAQ/trust-center strings of `FamilyOnlyHome` (frozen product wording; no Solana code). The dormant "Marketstack EOD" source label exists in Family ledger code but the approved snapshot is `DISABLED` and the pilot ledger refuses any source other than "Hypothetical practice price". `dist/server/vinext-server.json` holds vinext's per-build prerender secret: it is not an asset, is never served, and any request using it still has to pass the access gate. `dist/server/wrangler.json` records the absolute local config path of the build machine (as in the pilot artifact).

## C. Dependency advisories

| Scope | Advisories | Status |
|---|---|---|
| `apps/web` full tree (`npm audit`) | 4 moderate: `@solana/web3.js` → `jayson` → `stream-json` (GHSA-528h-pc64-c93x, GHSA-hqr4-qq8f-hg3x, GHSA-mjw6-4jj6-33hc), `uuid` (GHSA-w5hq-g745-h8pq). Only "fix" offered is a semver-major `@solana/web3.js` 3.x | **Unchanged in the canonical tree** (no forced major upgrade). |
| **Staging runtime** (what the Worker can execute) | **0**. None of `@solana/web3.js`, `jayson`, `stream-json`, `uuid`, `rpc-websockets` is bundled (source-map inventory), no marker of them appears in any output file, and the server output imports nothing outside the artifact except `node:*`/`cloudflare:workers`. | **Resolved by verified exclusion.** `@solana/web3.js` was only reachable from the World's Fair desk page, which is not compiled into the staging artifact. |
| Repository root (canonical backend, `npm audit`) | 28 (1 low, 16 moderate, 11 high) in `@coral-xyz/anchor`, `@orca-so/*`, `@solana/spl-token`, `@modelcontextprotocol/sdk`, `zod`, `mocha`, … | **Out of the staging runtime** (no root code is in the artifact). Not changed: fixes need major upgrades of the canonical backend, outside this issue. Reported for completeness. |

## D. Private staging plan (proposal; nothing created)

### D1. Design: two independent fail-closed layers

1. **Cloudflare Access** (Zero Trust, self-hosted application) in front of the staging hostname: identity check before any request reaches the Worker.
2. **The Worker's own gate** on every request, static assets included (`run_worker_first: true`): requires a `Cf-Access-Jwt-Assertion` that is RS256-signed by the team's current Access key (fetched only from `https://<team>.cloudflareaccess.com/cdn-cgi/access/certs`; the Worker has no static or configured key set, so no variable can supply or override keys), with `aud` = this Access application, `iss` = the team, integer `exp`/`iat` (and `nbf` if present) with 60 s leeway and a lifetime of at most 24 h, an `email` claim (service tokens refused), and SHA-256(lower-cased email) in an allowlist secret of at most 20 digests. Anything missing or malformed in the configuration → **503 for everyone**. No secret link, cookie, query parameter or other header is accepted. The Worker removes the assertion and cookies before rendering.

So a missing, mis-scoped or accidentally widened Access policy, a forgotten `workers.dev` toggle, a preview/version URL or an alternate route still cannot serve the app to anyone who is not an approved identity, and a deploy of the repository file as-is serves 503.

### D2. Entry points

| Entry point | Control |
|---|---|
| Custom staging hostname (preferred: a new hostname on a zone already in the account, e.g. a subdomain reserved for review; chosen by the owner) | Access application + Worker gate |
| `*.workers.dev` | Disabled (`workers_dev:false`). If ever enabled, Worker gate still denies (no valid assertion). If the account has no usable zone, the reviewed alternative is `workers_dev:true` **with** Cloudflare's "Access for workers.dev" toggle; that is a config change requiring separate review. |
| Preview / version URLs | Disabled (`preview_urls:false`); Worker gate still denies |
| Static assets | Served only through the Worker (`run_worker_first: true`) after the gate |
| Direct origin | None: Workers have no origin server; assets are bound to this Worker only |
| Alternate routes / other Workers | No routes in config; no service bindings; no other Worker references this one |
| Existing Workers (`cresco`, `cresco-family-web`, `cresco-family-api`, `cresco-api-stocklana`) and their domains | Untouched; the preflight refuses their hostnames |

### D3. Identity policy

- Access application type: self-hosted, hostname = the staging hostname only (no wildcard paths).
- One **Allow** policy: *Include → Emails* = the explicitly approved adult cofounders (≤ 20; owner-maintained list; emails live only in Cloudflare, never in the repository).
- No *Everyone*, email-domain, IP, country, *Bypass* or *Service Auth* rules. Login method: the account's existing IdP or one-time PIN. Session duration: 8 h (must not exceed 24 h: the Worker refuses tokens living longer). App launcher visibility off.
- Worker secret `CRESCO_STAGING_ALLOWED_EMAIL_SHA256` = the SHA-256 hex digests of the same lower-cased emails, comma-separated (compute locally, e.g. `printf %s 'name@example.org' | sha256sum`).
- Adults only. No child accounts, no family recruitment, no sharing of the URL until post-deployment verification passes.

### D4. Deployment procedure (only after explicit written authorization of a single private deployment)

Order prevents anonymous access at every step: inventory first (read-only), Access next, Worker created sealed, allowlist next, hostname last.

0. **Step 0 — read-only Cloudflare inventory (mandatory, before any resource creation).** With a read-only API token (Account Settings, Workers Scripts, Zone, DNS, Workers Routes, Access Apps and Policies, Access Organizations, Billing — all *Read*), run `STAGING_HOSTNAME=<host> CLOUDFLARE_API_TOKEN=<read-only token> [CLOUDFLARE_ACCOUNT_ID=…] node scripts/family-staging-cloudflare-inventory.mjs`. It sends only GET requests and prints account identity, subscriptions/plans (and whether Workers Paid exists), zones and their plans, the workers.dev subdomain, existing Workers (including the four that must stay untouched), existing custom domains/routes, the Access team domain and existing Access applications (names, domains, session durations; never policies or emails), and verdicts `workerNameAvailable`, `hostnameAvailable`. Proceed only on `CLOUDFLARE_INVENTORY INVENTORY_COMPLETE` with both verdicts true, a zone on the account covering the hostname, the Free plans confirmed and no charge implied. Otherwise **stop** and record what is NOT_VERIFIED. Revoke the read-only token afterwards. **Status in this branch: NOT_VERIFIED** (no account access).
1. Owner confirms the exact candidate SHA, the artifact hash, the hostname, the approved list, cost and rollback (this document) against the Step 0 report.
2. Clean checkout of the candidate SHA → `cd apps/web && npm ci && npm run build:family-staging`; record the printed `STAGING_ARTIFACT … sha256=…`.
3. `node scripts/verify-family-staging-artifact.mjs <SHA> <artifact sha256>` → `STAGING_ARTIFACT_VERIFIED`; then `node scripts/family-staging-deploy-dry-run.mjs <SHA> <artifact sha256>` → `STAGING_DRY_RUN_PASSED` (the unmodified `wrangler deploy --dry-run` uploads exactly the expected modules, assets and bindings; verifier before and after).
4. Zero Trust: create the Access application and Allow policy (D3) for the hostname. Note the AUD tag and team domain.
5. `STAGING_HOSTNAME=… STAGING_ACCESS_TEAM_DOMAIN=… STAGING_ACCESS_AUD=… STAGING_ALLOWLIST_COUNT=… node scripts/family-staging-preflight.mjs` → `STAGING_PREFLIGHT_PASSED` (checks local values only; it does not inspect the account — that is Step 0).
6. `npx wrangler deploy --config dist/server/wrangler.json --var CRESCO_ACCESS_TEAM_DOMAIN:<team> --var CRESCO_ACCESS_AUD:<aud>` — creates the new Worker with no route, no workers.dev, no preview URLs; with no allowlist yet, every request is 503. (Do **not** run `wrangler secret put` first: on a Worker that does not exist it creates one with a placeholder script.)
7. `npx wrangler secret put CRESCO_STAGING_ALLOWED_EMAIL_SHA256 --config dist/server/wrangler.json` (digests, never emails).
8. `npx wrangler secret list --name cresco-family-staging` → exactly one secret, `CRESCO_STAGING_ALLOWED_EMAIL_SHA256`. In the dashboard, confirm on `cresco-family-staging`: workers.dev off, preview URLs off, no routes, exactly the two vars, no other bindings, Workers Logs off. (Any extra variable such as a key set is ignored by the Worker, but its presence is still a stop condition: remove it.)
9. Attach the custom domain to `cresco-family-staging` only.
10. Run the post-deployment verification (D5). Share the URL with the approved cofounders only if every check passes; otherwise D7.

### D5. Post-deployment verification (hosted; required before sharing)

Anonymous-access denial (from a browser profile and a network with no Access session, and with `curl`):
- `https://<host>/`, `/try`, `/try/home`, a `/_next/static/chunks/*.js` asset, `/icon.svg` → Access login redirect (302 to `<team>.cloudflareaccess.com`) and **no app HTML or JS** in the body.
- `http://<host>/try` → redirect to HTTPS, then the same login redirect.
- `curl -H 'Cf-Access-Jwt-Assertion: forged' https://<host>/try` → Access login or Worker 403.
- `https://cresco-family-staging.<account>.workers.dev/` → not served (workers.dev disabled); preview/version URLs → not served.
- Sign in with an email **not** on the list → Access denies; if Access were misconfigured to admit it, the Worker answers 403.

Authorized cofounder access:
- Each approved cofounder signs in → `/try` renders; the full Family journey works; DevTools shows zero requests to any host other than the staging hostname (and the Access login hosts during sign-in); no CSP errors in the console.
- `curl -sI` with the cofounder's session confirms the A-section headers, including `Strict-Transport-Security` and `upgrade-insecure-requests`, on a page, a static asset, a 404 and the 308.
- `/worlds-fair`, `/parent/sign-in`, `/invest/AAPL`, `/_next/image?url=%2Ficon.svg&w=64&q=75` → 404.
- Every response, assets included, carries `Cache-Control: private, no-store`.
- After an approved cofounder signs out (`https://<host>/cdn-cgi/access/logout`), reloading the page, pressing Back and opening a previously loaded asset URL show the Access login, not the app.
- Measure Worker CPU time for a few page loads in the dashboard (Workers → cresco-family-staging → Metrics). If the Free plan's 10 ms limit is exceeded (errors 1102), stop (D9).

Record outcomes as OBSERVED with time, SHA and artifact hash. Any failure → D7 immediately.

### D6. Costs (expected; verify against the account's current plan before deploying)

- Workers: each page view is roughly 40–60 Worker invocations (gate on every asset). Free plan allows 100,000 requests/day → ample for a handful of adult reviewers. **Open item:** the Free plan's 10 ms CPU limit per request must be checked against server-rendered pages after deployment (first-render CPU was not measured on Cloudflare). If pages exceed it, the fix is the Workers Paid plan, which is a paid service and therefore **a stop condition** requiring separate owner approval.
- Workers static assets: no extra charge. No KV, D1, R2, Durable Objects or Queues.
- Cloudflare Zero Trust / Access: Free plan covers up to 50 users → $0 for ≤ 20 cofounders.
- Custom hostname on an existing zone: $0. A new domain registration would cost money → not proposed.
- Expected total: **$0/month** if the Free CPU limit holds; otherwise stop and ask.

### D7. Rollback, emergency shutdown, removal of a cofounder, and key-cache limits

Emergency shutdown (any one is enough; fastest first). Propagation times on Cloudflare's network are **not verified** (no deployment); expect seconds to minutes, not an instant global stop:
1. `npx wrangler secret delete CRESCO_STAGING_ALLOWED_EMAIL_SHA256 --name cresco-family-staging` → the Worker answers 503 to every request, valid token or not, as soon as the new version is live. **Locally OBSERVED** on the exact artifact (the "shutdown" Worker of the review harness: pages, assets and RSC all 503).
2. Zero Trust: disable the Allow policy (or add a Block-everyone policy) and **revoke existing sessions** for the application → nobody passes Access.
3. Detach the custom domain from `cresco-family-staging` (Workers → Settings → Domains & Routes).
4. `npx wrangler rollback --name cresco-family-staging` to the previous version, or `npx wrangler delete --name cresco-family-staging` to remove the Worker.
None of these touches `cresco`, `cresco-family-web`, `cresco-family-api`, `cresco-api-stocklana` or their domains.

Removing one cofounder (all three steps):
1. Update the `CRESCO_STAGING_ALLOWED_EMAIL_SHA256` secret without their digest (`wrangler secret put …`). The Worker refuses them on the next request once the version is live (unit-tested).
2. Zero Trust: remove their email from the Allow policy **and revoke their existing Access sessions** (Access → Users → the user → Revoke sessions), so the edge stops admitting them before their session would expire.
3. Ask them to sign out (`/cdn-cgi/access/logout`) and clear the site's data in their browser. Nothing protected is cacheable (`private, no-store`), so this removes only cookies/session state.

Signing-key cache limits (by design; unit-tested):
- Keys are fetched from the team's certs URL and cached per Worker isolate for **10 minutes**. A key that Cloudflare withdraws can stay trusted for up to 10 minutes in an isolate that cached it.
- An unknown key id triggers a refetch at most every **30 seconds**, so a rotation is picked up within about 30 s.
- Key rotation is therefore not an instant kill switch; deleting the allowlist secret (step 1) is.

### D8. Privacy implications

- **The app** keeps all practice state in the browser tab's memory only (unchanged); sets no cookies; makes no third-party requests (CSP `default-src 'none'`/`connect-src 'self'`); has no analytics; no market data, chart or outside links (pilot configuration).
- **The Worker** stores nothing; has no bindings; Workers Logs/observability are **off**; it reads the email claim only to hash and compare it, never logs it. Its only outbound request is to the Access team's public key endpoint (cached ~10 minutes).
- **Cloudflare Access (outside the app)** handles sign-in: it sets the `CF_Authorization` session cookie on the staging hostname (and its own cookie on the team domain) and records authentication events (email, IP, time, decision) in the Zero Trust logs, retained per Cloudflare's plan retention. Cloudflare's standard aggregated request analytics also exist for the zone/Worker. No logpush or export is proposed. These are disclosed to the cofounders before access.
- No child data: no child accounts, no recording, no recruitment.

### D9. Stop conditions (do not deploy, or shut down per D7)

- Step 0 inventory not `INVENTORY_COMPLETE`, or it shows the Worker name or hostname taken, no zone for the hostname, or any implied cost.
- Build check, artifact verifier, deploy dry run or preflight not all PASS; artifact hash differs from the one recorded.
- The deployed Worker has any secret other than the allowlist, or any variable other than the two access vars.
- Any anonymous request on any entry point receives app HTML/JS, or an unapproved identity reaches the app.
- Any request from the app to a host other than the staging hostname (Access sign-in hosts excepted).
- CSP violations in normal use; missing headers on the real hostname.
- The Free CPU limit is exceeded (paid plan would be needed), or any cost appears.
- Any change would touch an existing Worker, route, domain or deployment.
- Anything requiring child accounts, external financial data, analytics or recording.

## E. Product preserved

The staging tree re-exports the existing pages, so product code is identical to the pilot's. The full existing Family browser suite (pilot mode, strict "no request leaves this machine" checks) passed against the staging artifact through the simulated Access edge: 24 lessons (17 Child + 7 Parent), the guided five-screen Real Companies journey, exact ledger/average-cost accounting, Parent/My Key, approve-once/stale/duplicate guards, held-Enter/rapid-click single-trade guards, separate credits and paper dollars, hypothetical-only price source, inert outside links, charts off, disabled market snapshot. Unit tests (270) cover the same domain logic. Normal development (`next build`, canonical vinext build, normal public Family build) and the local pilot (`build:family-pilot`, verifier, its browser suite) still pass; the pilot's loopback tests were not modified.

## F. Evidence matrix (`61937dd` unless stated)

| # | Check | Command | Result | Kind |
|---|---|---|---|---|
| 1 | Staging clean build + 32 isolation/seal/upload checks | `npm run build:family-staging` | 32 PASS, 0 FAIL, `sha256 295d172c…c8acd`, 291 files; `f16-staging-evidence/build-checks-61937dd.txt` | OBSERVED |
| 2 | Unmodified Wrangler deploy dry run of the verified artifact | `node scripts/family-staging-deploy-dry-run.mjs 61937dd… 295d172c…` | `STAGING_DRY_RUN_PASSED`: verifier before/after, 177 modules, 82 assets, bindings `ASSETS` + 2 vars, no maps/secrets; `deploy-dry-run-61937dd.txt` (run twice: after the build and after the browser run) | OBSERVED |
| 3 | Artifact tampering | one byte appended; `upload_source_maps` flipped; a key-set var added to the config; an extra server module | each `STAGING_ARTIFACT_NOT_VERIFIED`; restored copy verifies | OBSERVED |
| 4 | Gate / headers / transport / tree / key-cache / time-claim unit tests + Step 0 inventory tests | `npx vitest run src/family-staging` | 77 passed | OBSERVED |
| 5 | All unit tests | `npx vitest run` | 38 files, 303 passed, 0 failed | OBSERVED |
| 6 | Typecheck / lint | `npm run typecheck`, `npm run lint` | 0 errors; 3 warnings, all pre-existing | OBSERVED |
| 7 | Adversarial security suite on the exact artifact (review, hosted-simulation, loopback-team-on-hosted, shutdown Workers; revocation cache test) | `FAMILY_PILOT_BUILD=1 npx playwright test -c playwright.family-staging.config.mjs --project staging-security` | 130 passed | OBSERVED |
| 8 | Full Family suite on the staging artifact, phone emulation (Chromium) and desktop Chromium | same config, all projects | 280 passed, 0 failed, 0 flaky, 4 skipped by design (2 phone-only on desktop, 2 normal-build-only); `playwright-staging-61937dd.txt` | OBSERVED |
| 9 | Independent-style probes (scripts outside the repo): 34 JWT cases, header/CSP/nonce probe incl. an injected request-CSP nonce, static-key probe on review/hosted/shutdown Workers, browser revocation probe | session scratch scripts | 0 mismatches; 0 header failures; attacker 403 / hosted-loopback 503 / shutdown 503; cached asset after revocation 403 | OBSERVED |
| 10 | Artifact unchanged after browser runs and dry runs | verifier | `STAGING_ARTIFACT_VERIFIED` | OBSERVED |
| 11 | Pilot build + verifier (unchanged config) and desktop suite | `npm run build:family-pilot`; verifier; `playwright.family-public.config.mjs --project public-family-desktop` | `PILOT_ARTIFACT_VERIFIED` (`a0ceba4a…999c`); 68 passed, 3 skipped | OBSERVED |
| 12 | Normal public Family build + desktop suite | `npm run build:public-family`; same config | 66 passed, 5 skipped | OBSERVED |
| 13 | Canonical builds | `npm run build`, `npm run build:vinext` | both exit 0 | OBSERVED |
| 14 | Repository root tests | `npm test` | 286 passed | OBSERVED |
| 15 | Advisory scope | `npm audit` (apps/web) + source-map inventory | 4 moderate in the canonical tree, 0 in the staging runtime (unchanged from `42fc812`) | OBSERVED |
| 16 | Pilot/Windows/CI/app unchanged since `33cf181` | `git diff 33cf181 61937dd -- <pilot scripts, pilot specs, src/app, src/components, src/lib, src/proxy.ts, .github, family-v3-local-pilot.ps1>` | empty | OBSERVED |
| 17 | **Step 0 Cloudflare inventory** | `node scripts/family-staging-cloudflare-inventory.mjs` | **NOT_VERIFIED**: no token/account access in this session | NOT_RUN |
| 18 | iPhone WebKit projects; canonical WebKit suite | — | NOT RUN: WebKit not installed here | NOT_RUN |
| 19 | Windows build/verify; physical devices; formal WCAG audit | — | NOT RUN | NOT_RUN |
| 20 | Hosted Access, anonymous denial on real entry points, real headers/HSTS, CPU limit, shutdown propagation | D5 | NOT RUN by design (no deployment authorized) | NOT_RUN |
| 21 | Independent third-party audit | — | NOT RUN (both audits so far were by the authoring session) | NOT_RUN |

Local simulation vs hosted: rows 1–16 run the exact artifact under local wrangler/workerd. The "hosted simulation" Workers see an `https://family-review.example.org` URL via `wrangler dev --local-upstream`; they prove the Worker's own behaviour for hosted-form requests, not Cloudflare Access, DNS, TLS, the real Access keys, platform propagation or CPU limits. The hosted-simulation Worker attempts one GET to `https://f16-hosted-simulation.cloudflareaccess.com/cdn-cgi/access/certs` (a non-existent team); in this sandbox DNS fails and the gate denies.

## Independent-audit instructions

On a clean machine (Linux, macOS or Windows; Node ≥ 22):

```bash
git clone https://github.com/Faadil1/cresco && cd cresco && git checkout 61937ddf42407c1abbbbc627117da5e56f618718
cd apps/web && npm ci
npm run build:family-staging                      # expect 27 PASS and a STAGING_ARTIFACT line; record its sha256
node scripts/verify-family-staging-artifact.mjs 61937ddf42407c1abbbbc627117da5e56f618718 <sha256 you recorded>
node scripts/family-staging-deploy-dry-run.mjs 61937ddf42407c1abbbbc627117da5e56f618718 <sha256 you recorded>   # unmodified wrangler dry run, no credentials
npx vitest run src/family-staging                 # gate, headers, transport, tree
FAMILY_PILOT_BUILD=1 npx playwright test -c playwright.family-staging.config.mjs   # add STAGING_WEBKIT=1 if WebKit is installed
node scripts/verify-family-staging-artifact.mjs 61937ddf42407c1abbbbc627117da5e56f618718 <same sha256>   # unchanged after tests
cat dist/FAMILY_STAGING_MANIFEST.json             # routes, bundled packages and app sources
```

Then audit by hand: `src/family-staging/access-gate.ts` (token checks, fail-closed config, headers), `src/family-staging/worker.ts` (order of checks, path gate), `wrangler.family-staging.jsonc`, the D4 order and D7 shutdown. Try your own paths/headers against the harness (`npm run serve:family-staging-review`): `:3100` simulated Access edge; `:3101` review Worker reached without Access (must be 403; it also carries an attacker key set in `CRESCO_ACCESS_JWKS`, which must have no effect); `:3103` hosted simulation (`https://family-review.example.org`, real-form team, attacker key set + attacker allowlisted: attacker tokens must be 403); `:3104` hosted simulation with a loopback team (must be 503); `:3105` emergency-shutdown state (must be 503); `:3102` the harness's own key endpoint. Tokens can be signed with the per-run review key (issuer `http://127.0.0.1:3102`) or attacker key from `<tmpdir>/cresco-family-staging-review/state.json`. Remember the harness is a local simulation: it proves the Worker's own gate, not the hosted Access policy.

## Gates remaining (from issue #139)

1. Independent targeted security/isolation audit of this branch (above).
2. Owner review of the exact staging SHA, artifact, access plan, cost and rollback.
3. Explicit written authorization for **one** private staging deployment; then D4–D5; share only after D5 passes; otherwise D7.
4. Family pilot remains separate (consent/assent, retention, Windows/physical-device/accessibility checks, written session authorization). Proposed price-card wording correction: `pilot/07_HYPOTHETICAL_PRICE_CARDS_PROPOSED_REVISION_F16.md` (not adopted). Public release not authorized.
