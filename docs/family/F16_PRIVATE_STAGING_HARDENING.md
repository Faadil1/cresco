# F16: production hardening and private staging readiness (issue #139)

**Verdict: `READY_FOR_PRIVATE_STAGING_REVIEW`** — ready for the independent security/isolation audit and the owner's review of the exact SHA, artifact, access plan, cost and rollback. **Not** a deployment authorization and **not** a launch authorization. Nothing was deployed, no Cloudflare resource was created or changed, nothing was merged, no CI workflow was changed or dispatched.

| | |
|---|---|
| Baseline | `d1e1d67d0029f58e48fe21203d408846eaad5be1` (draft PR #138, unchanged). PR #127 (`9437bf0`) unchanged. |
| Candidate code SHA | `42fc812480794ee9d5926f2f74ba9908f93be70a` (branch `f16-private-staging-hardening`). Later commits on the branch add documentation and evidence only (`git diff 42fc812 HEAD -- apps/web` is empty). |
| Staging artifact (built at `42fc812`, clean tree, Linux, Node v22.23.5) | `sha256 ca267e5e9a8b2ac1f78dd52412502ffa4a488d3dc2d54c1cd4eaf648d0020282`, 291 files (dist/client + dist/server; digest method in `scripts/family-pilot-artifact.mjs`) |
| Pilot artifact rebuilt at `42fc812` (regression only; the Windows-verified pilot artifact `9be83c7c…` of `d1e1d67` is unaffected) | `sha256 1c16131dcb1dd956dfb2a3aa9f70f6ac78a387718cd2a5f2b59c2dec28863e69`, 477 files |
| Proposed Worker | **new** `cresco-family-staging` (not created) |

Artifact hashes name one build: vinext writes a random build ID, so every rebuild has a new hash (as recorded in `c33408a`). An auditor builds once, records the hash printed by the build, verifies it with `verify-family-staging-artifact.mjs`, and must not rebuild after verifying.

## What changed (all in `apps/web`, plus these docs)

| Area | Files | Effect on existing configurations |
|---|---|---|
| Family-only app tree | `src/family-staging/app/**` (31 files): every `/try` page and layout as a two-line re-export of the canonical module, a root layout without the canonical `StoreProvider`, `/` rendering `FamilyOnlyHome` directly, the existing `not-found`/`error`/`icon.svg` | None; used only when `CRESCO_FAMILY_STAGING=1` (vinext `appDir`). A unit test fails if the tree stops mirroring `src/app/try` or stops being pure re-exports. |
| Access gate + headers | `src/family-staging/access-gate.ts`, `worker.ts`, `virtual-modules.d.ts` | None (staging Worker only). |
| Worker config | `wrangler.family-staging.jsonc` | New file. |
| Build/verify | `scripts/build-family-staging.mjs`, `assert-family-staging-build.mjs`, `verify-family-staging-artifact.mjs`, `family-staging-preflight.mjs`, `vite.config.ts` (staging branch only), `package.json` (3 new scripts) | Canonical/pilot/public builds take the same path as before. |
| Local review harness + tests | `scripts/serve-family-staging-review.mjs`, `playwright.family-staging.config.mjs`, `e2e/family-staging-security.spec.mjs`, `src/family-staging/access-gate.test.ts`, `e2e/family-worker-specs.mjs` (+1 export), `playwright.config.mjs` (ignores the staging-only spec) | `playwright.family-public.config.mjs` and all existing specs unchanged. |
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
| `Cache-Control` | `private, no-store`; hashed `/_next/static/*` assets `private, max-age=31536000, immutable` |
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

Full output: `docs/family/f16-staging-evidence/build-checks-42fc812.txt` (27 PASS, 0 FAIL).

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
2. **The Worker's own gate** on every request, static assets included (`run_worker_first: true`): requires a `Cf-Access-Jwt-Assertion` that is RS256-signed by the team's current Access key (fetched only from `https://<team>.cloudflareaccess.com/cdn-cgi/access/certs`), with `aud` = this Access application, `iss` = the team, valid `exp`/`nbf`/`iat` (60 s leeway), an `email` claim (service tokens refused), and SHA-256(lower-cased email) in an allowlist secret of at most 20 digests. Anything missing or malformed in the configuration → **503 for everyone**. No secret link, cookie, query parameter or other header is accepted. The Worker removes the assertion and cookies before rendering.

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
- No *Everyone*, email-domain, IP, country, *Bypass* or *Service Auth* rules. Login method: the account's existing IdP or one-time PIN. Session duration: 8 h. App launcher visibility off.
- Worker secret `CRESCO_STAGING_ALLOWED_EMAIL_SHA256` = the SHA-256 hex digests of the same lower-cased emails, comma-separated (compute locally, e.g. `printf %s 'name@example.org' | sha256sum`).
- Adults only. No child accounts, no family recruitment, no sharing of the URL until post-deployment verification passes.

### D4. Deployment procedure (only after explicit written authorization of a single private deployment)

Order prevents anonymous access at every step: Access first, Worker created sealed, allowlist next, hostname last.

1. Owner confirms the exact candidate SHA, the artifact hash, the hostname, the approved list, cost and rollback (this document).
2. Clean checkout of the candidate SHA → `cd apps/web && npm ci && npm run build:family-staging`; record the printed `STAGING_ARTIFACT … sha256=…`.
3. `node scripts/verify-family-staging-artifact.mjs <SHA> <artifact sha256>` → `STAGING_ARTIFACT_VERIFIED`.
4. Zero Trust: create the Access application and Allow policy (D3) for the hostname. Note the AUD tag and team domain.
5. `STAGING_HOSTNAME=… STAGING_ACCESS_TEAM_DOMAIN=… STAGING_ACCESS_AUD=… STAGING_ALLOWLIST_COUNT=… node scripts/family-staging-preflight.mjs` → `STAGING_PREFLIGHT_PASSED` (read-only; prints the command sequence).
6. `npx wrangler deploy --config dist/server/wrangler.json --var CRESCO_ACCESS_TEAM_DOMAIN:<team> --var CRESCO_ACCESS_AUD:<aud>` — creates the new Worker with no route, no workers.dev, no preview URLs; with no allowlist yet, every request is 503. (Do **not** run `wrangler secret put` first: on a Worker that does not exist it creates one with a placeholder script.)
7. `npx wrangler secret put CRESCO_STAGING_ALLOWED_EMAIL_SHA256 --config dist/server/wrangler.json` (digests, never emails).
8. In the dashboard, confirm on `cresco-family-staging`: workers.dev off, preview URLs off, no routes, vars as set, no other bindings, Workers Logs off.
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

Record outcomes as OBSERVED with time, SHA and artifact hash. Any failure → D7 immediately.

### D6. Costs (expected; verify against the account's current plan before deploying)

- Workers: each page view is roughly 40–60 Worker invocations (gate on every asset). Free plan allows 100,000 requests/day → ample for a handful of adult reviewers. **Open item:** the Free plan's 10 ms CPU limit per request must be checked against server-rendered pages after deployment (first-render CPU was not measured on Cloudflare). If pages exceed it, the fix is the Workers Paid plan, which is a paid service and therefore **a stop condition** requiring separate owner approval.
- Workers static assets: no extra charge. No KV, D1, R2, Durable Objects or Queues.
- Cloudflare Zero Trust / Access: Free plan covers up to 50 users → $0 for ≤ 20 cofounders.
- Custom hostname on an existing zone: $0. A new domain registration would cost money → not proposed.
- Expected total: **$0/month** if the Free CPU limit holds; otherwise stop and ask.

### D7. Rollback and emergency shutdown (any one is enough; fastest first)

1. `npx wrangler secret delete CRESCO_STAGING_ALLOWED_EMAIL_SHA256 --name cresco-family-staging` → every request 503 within seconds (fail closed).
2. Zero Trust: disable the Allow policy (or add a Block-everyone policy) → nobody passes Access.
3. Detach the custom domain from `cresco-family-staging` (Workers → Settings → Domains & Routes).
4. `npx wrangler rollback --name cresco-family-staging` to the previous version, or `npx wrangler delete --name cresco-family-staging` to remove the Worker.
None of these touches `cresco`, `cresco-family-web`, `cresco-family-api`, `cresco-api-stocklana` or their domains.

### D8. Privacy implications

- **The app** keeps all practice state in the browser tab's memory only (unchanged); sets no cookies; makes no third-party requests (CSP `default-src 'none'`/`connect-src 'self'`); has no analytics; no market data, chart or outside links (pilot configuration).
- **The Worker** stores nothing; has no bindings; Workers Logs/observability are **off**; it reads the email claim only to hash and compare it, never logs it. Its only outbound request is to the Access team's public key endpoint (cached ~10 minutes).
- **Cloudflare Access (outside the app)** handles sign-in: it sets the `CF_Authorization` session cookie on the staging hostname (and its own cookie on the team domain) and records authentication events (email, IP, time, decision) in the Zero Trust logs, retained per Cloudflare's plan retention. Cloudflare's standard aggregated request analytics also exist for the zone/Worker. No logpush or export is proposed. These are disclosed to the cofounders before access.
- No child data: no child accounts, no recording, no recruitment.

### D9. Stop conditions (do not deploy, or shut down per D7)

- Build check, artifact verifier or preflight not all PASS; artifact hash differs from the one recorded.
- Any anonymous request on any entry point receives app HTML/JS, or an unapproved identity reaches the app.
- Any request from the app to a host other than the staging hostname (Access sign-in hosts excepted).
- CSP violations in normal use; missing headers on the real hostname.
- The Free CPU limit is exceeded (paid plan would be needed), or any cost appears.
- Any change would touch an existing Worker, route, domain or deployment.
- Anything requiring child accounts, external financial data, analytics or recording.

## E. Product preserved

The staging tree re-exports the existing pages, so product code is identical to the pilot's. The full existing Family browser suite (pilot mode, strict "no request leaves this machine" checks) passed against the staging artifact through the simulated Access edge: 24 lessons (17 Child + 7 Parent), the guided five-screen Real Companies journey, exact ledger/average-cost accounting, Parent/My Key, approve-once/stale/duplicate guards, held-Enter/rapid-click single-trade guards, separate credits and paper dollars, hypothetical-only price source, inert outside links, charts off, disabled market snapshot. Unit tests (270) cover the same domain logic. Normal development (`next build`, canonical vinext build, normal public Family build) and the local pilot (`build:family-pilot`, verifier, its browser suite) still pass; the pilot's loopback tests were not modified.

## F. Evidence matrix (`42fc812` unless stated)

| # | Check | Command | Result | Kind |
|---|---|---|---|---|
| 1 | Staging clean build + 27 isolation/seal checks | `npm run build:family-staging` | 27 PASS, 0 FAIL, `sha256 ca267e5e…0282`, 291 files | OBSERVED |
| 2 | Staging artifact verifier (before and after the browser run) | `node scripts/verify-family-staging-artifact.mjs 42fc812… ` | `STAGING_ARTIFACT_VERIFIED` both times | OBSERVED |
| 3 | Gate/header/transport/tree unit tests | `npx vitest run src/family-staging` | 44 passed | OBSERVED |
| 4 | All unit tests | `npx vitest run` | 37 files, 270 passed, 0 failed | OBSERVED |
| 5 | Typecheck / lint / copy lint | `npm run typecheck`, `npm run lint`, `npm run copy:lint` | 0 errors; 3 warnings, all pre-existing; copy lint passed | OBSERVED |
| 6 | Adversarial security suite on the artifact | `FAMILY_PILOT_BUILD=1 npx playwright test -c playwright.family-staging.config.mjs --project staging-security` | 118 passed | OBSERVED |
| 7 | Full Family suite on the staging artifact, phone emulation (Chromium) | same config, `staging-mobile-chromium` | 82 passed, 1 skipped (normal-build-only test) | OBSERVED |
| 8 | Full Family suite on the staging artifact, desktop Chromium | same config, `staging-desktop-chromium` | 68 passed, 3 skipped (2 phone-only, 1 normal-build-only) | OBSERVED |
| 9 | Total staging browser run | all three projects | 268 passed, 0 failed, 0 flaky, 4 skipped; list in `f16-staging-evidence/playwright-staging-42fc812.txt` | OBSERVED |
| 10 | Unconfigured artifact fails closed on the real runtime | `wrangler dev` on the artifact with no vars | 503 + full headers | OBSERVED |
| 11 | Pilot build + verifier (unchanged config) | `npm run build:family-pilot`; `verify-family-pilot-artifact.mjs` | 0 TradingView, marker present, `PILOT_ARTIFACT_VERIFIED` (`1c16131d…3e69`) | OBSERVED |
| 12 | Pilot browser suite, desktop | `FAMILY_PILOT_BUILD=1 npx playwright test -c playwright.family-public.config.mjs --project public-family-desktop` | 68 passed, 3 skipped | OBSERVED |
| 13 | Normal public Family build + desktop suite | `npm run build:public-family`; same config without `FAMILY_PILOT_BUILD` | 66 passed, 5 skipped | OBSERVED |
| 14 | Canonical builds | `npm run build` (Next), `npm run build:vinext` | both exit 0; canonical pages render | OBSERVED |
| 15 | Repository root tests (quality gate + 286 node tests) | `npm test` at repo root | 286 passed | OBSERVED |
| 16 | Advisory scope | `npm audit` (web, web `--omit=dev`, root) + source-map inventory | web 4 moderate, all excluded from staging runtime; root 28 outside staging | OBSERVED |
| 17 | iPhone **WebKit** projects (pilot and staging) | `playwright.family-public.config.mjs` `public-family-webkit`; `STAGING_WEBKIT=1` | **NOT RUN**: WebKit is not installed in this environment (only Chromium). Phone layouts were run in Chromium emulation (row 7). | NOT RUN |
| 18 | Canonical Playwright suite | `playwright.config.mjs` (WebKit-only) | **NOT RUN** (same reason); canonical builds and page renders checked (row 14) | NOT RUN |
| 19 | Windows build / artifact verification of the staging artifact | — | **NOT RUN** (no Windows machine here). Windows guard unchanged. | NOT RUN |
| 20 | Physical devices; formal WCAG audit (axe or manual) | — | **NOT RUN**. Existing keyboard/focus/dialog tests (A10, N5, N9) passed in rows 7–8. | NOT RUN |
| 21 | Hosted Access, headers, anonymous denial, CPU limit | D5 | **NOT RUN by design** (no deployment authorized) | NOT RUN |
| 22 | Cloudflare account inventory | — | **NOT RUN**: no account access in this session; the earlier read-only inventories in `docs/family/CLOUDFLARE-*` were not re-run | NOT RUN |
| 23 | CI workflows | — | **Not modified, not dispatched.** The new suites are not wired into CI; doing so needs separate approval. | — |

Failures found during this work and fixed before the candidate SHA: the first typecheck caught that moving `Wordmark` out of `shell.tsx` with a bare re-export left `shell.tsx`'s own use undefined (would have broken canonical pages at runtime); fixed with an import + re-export and verified by rendering canonical pages. One existing spec expected the 404 body "This deployment is Family-only."; the staging Worker now uses that same text. An early version of the CSP test tried to prove `eval` blocking through `page.evaluate`, which DevTools runs outside the page CSP; that sub-check was replaced by a `data:` script test (the header test asserts no `'unsafe-eval'`).

## Independent-audit instructions

On a clean machine (Linux, macOS or Windows; Node ≥ 22):

```bash
git clone https://github.com/Faadil1/cresco && cd cresco && git checkout 42fc812480794ee9d5926f2f74ba9908f93be70a
cd apps/web && npm ci
npm run build:family-staging                      # expect 27 PASS and a STAGING_ARTIFACT line; record its sha256
node scripts/verify-family-staging-artifact.mjs 42fc812480794ee9d5926f2f74ba9908f93be70a <sha256 you recorded>
npx vitest run src/family-staging                 # gate, headers, transport, tree
FAMILY_PILOT_BUILD=1 npx playwright test -c playwright.family-staging.config.mjs   # add STAGING_WEBKIT=1 if WebKit is installed
node scripts/verify-family-staging-artifact.mjs 42fc812480794ee9d5926f2f74ba9908f93be70a <same sha256>   # unchanged after tests
cat dist/FAMILY_STAGING_MANIFEST.json             # routes, bundled packages and app sources
```

Then audit by hand: `src/family-staging/access-gate.ts` (token checks, fail-closed config, headers), `src/family-staging/worker.ts` (order of checks, path gate), `wrangler.family-staging.jsonc`, the D4 order and D7 shutdown. Try your own paths/headers against `http://127.0.0.1:3101` (Worker without Access: must be 403) and `http://127.0.0.1:3100` (simulated edge; adversarial tokens can be signed with the per-run key in `<tmpdir>/cresco-family-staging-review/state.json`). Remember the harness is a local simulation: it proves the Worker's own gate, not the hosted Access policy.

## Gates remaining (from issue #139)

1. Independent targeted security/isolation audit of this branch (above).
2. Owner review of the exact staging SHA, artifact, access plan, cost and rollback.
3. Explicit written authorization for **one** private staging deployment; then D4–D5; share only after D5 passes; otherwise D7.
4. Family pilot remains separate (consent/assent, retention, Windows/physical-device/accessibility checks, written session authorization). Proposed price-card wording correction: `pilot/07_HYPOTHETICAL_PRICE_CARDS_PROPOSED_REVISION_F16.md` (not adopted). Public release not authorized.
