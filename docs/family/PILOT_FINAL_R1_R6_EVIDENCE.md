# Supervised pilot: final R1–R6 remediation, evidence matrix

**Branch:** `claude/family-ux-overhaul-2026-11-16` (draft PR #127). Starting point: `73871e0`.
**Code candidate tested here:** `1bd690d8edaa6de6c7d452747800e1b3d29e18b4`. Commits after it change documentation only. The final candidate SHA is in the PR comment, with the full pilot suite and the artifact verification re-run on a clean build of that exact SHA.

**Unchanged:**
- the pinned Windows pilot guard;
- the CI workflows and the deployment settings;
- the market-data switch (still DISABLED);
- the 24 interactive lessons, the separate ledgers, the simulated Parent safeguards and the approved visual identity.

**Not done:** redesign, new features, recruitment, merge, deployment, paid services.

## Matrix

| # | Requirement | Status | What changed | Evidence |
|---|---|---|---|---|
| R1 | No TradingView in the pilot artifact (sources, instructions, disclaimers) | **DONE** (fix in `73871e0`, re-verified on a clean build) | **Already in `73871e0`:** pilot-only source list, wording and outside-source text; the third-party chart in its own module. **Build gate:** `assert-family-pilot-build.mjs`. | Clean build of `1bd690d` (dist deleted first): `PILOT_BUNDLE_SCAN files=425 sourceMapsRemoved=270 tradingviewHits=0 pilotMarker=true`. An independent `grep -rli tradingview dist/client dist/server` finds **0** files, and `find dist -name '*.map'` finds **0**. The normal build still has it in 2 client files, as intended. |
| R2 | Correct the evidence document; verify client and server on a clean build | **DONE** | The N1 row of `PILOT_READINESS_EVIDENCE_46443f0.md` now says plainly that its "0 files" claim was wrong (case-sensitive scan) and points here. | As R1: both `dist/client` and `dist/server`, every non-binary file, case-insensitive, from an empty `dist`. |
| R3 | Pilot documents consistent: no stale chart opt-in, no misleading price statements | **DONE** | **Plan:** prices are "invented, not a real price", not "user-entered, not verified"; the stop criterion no longer excuses an "opt-in TradingView chart"; no chart exists in the pilot build; the hypothetical source is the **only** option, not "preset". **Safeguarding:** "before the chart opt-in" is replaced by "any host other than 127.0.0.1, no expected exception". | `grep -i "opt-in\|user-entered"` over the plan and `pilot/` finds nothing. The facilitator script and the price cards already matched the pilot build. |
| R4 | Pilot source selector: only "Hypothetical practice price"; outside links cannot be followed; attribution kept offline | **DONE** | **Selector and ledger:** the selector offers one option, and the ledger refuses any other source in the pilot build (since `73871e0`). **Sources:** SEC filings, company sites and lesson sources are text with "(not opened in this supervised session)". **New:** a browser test tries to open them. | **Browser, pilot build:** options equal `["Hypothetical practice price"]`; no outside link on 18 routes or in opened "Read more" sections. Click, double-click, middle-click, Ctrl+click and Enter on SEC, investor-relations and lesson source text: same URL, no window, no request.<br>**Unit:** `family-pilot-sources.test.ts`. |
| R5 | Independent exact average-cost test for partial sales; shown to catch whole-cent rounding | **DONE** | New `src/lib/family-average-cost.test.ts`. **Model:** exact BigInt rationals, independent of the ledger. **Hand-computed cases:** 3 × 0.01 at $1.49 then sell 0.02 gives realized 0 and 149 cc left; two prices and partial sales give +$4.50 then +$2.00 in total; a non-dividing basis is kept to 1/100 ¢. **Random sessions:** 400 sessions of partial sales. **Checker:** cash exact every step; basis and realized within 0.5 cc per sale; exact on a closed position. | **Real ledger:** 4/4 pass.<br>**Whole-cent ledger written in the test:** reports +1¢ on the hand case; caught in more than 300 of 400 random sessions.<br>**Mutation of the real reducer** (sold basis rounded to whole cents, then reverted): **3 of the 4 R5 tests fail**. The 8 earlier audit tests, F6 included, all still passed, so this test adds real coverage. |
| R6 | Windows procedure: port conflicts, exact artifact, clean browser profile | **DONE** | **Manifest:** `build:family-pilot` writes `dist/FAMILY_PILOT_MANIFEST.json`: source commit, clean flag, file count, and an aggregate SHA-256 over every file's path and hash, excluding `.wrangler` state.<br>**Verifier:** `npm run verify:family-pilot -- <SHA> <sha256>` is read-only.<br>**Procedure:** check that nothing listens on 3100 before starting; after starting, check that the listener is this checkout's `workerd.exe`, on 127.0.0.1 only; use a new Edge profile with `--user-data-dir`, `--disable-extensions` and `--disable-sync`, confirm at `edge://extensions`, and delete it after; record the hash privately. | **Build:** `PILOT_ARTIFACT commit=1bd690d… clean=true files=465 sha256=3e3252f7…5094`.<br>**Two clean builds of the same later commit** gave different hashes. The framework writes a random build ID (a UUID in `BUILD_ID` and in chunk names), so the hash names one build, not one commit. The procedure now says not to rebuild between the check and the sessions.<br>**Verifier after building:** 8/8 PASS. **After serving it and running the full pilot suite:** the artifact hash is unchanged. With my temporary, untracked Playwright config present, the verifier correctly **fails** "the source tree is still clean now".<br>**Listener check:** the port-3100 listener is `node_modules/@cloudflare/workerd-*/bin/workerd` on `127.0.0.1`. |
| Suite | Configuration-aware browser suite; zero external requests across all pilot journeys | **DONE** | **Flag and guard:** `e2e/family-ready.mjs` exports `PILOT`. With `FAMILY_PILOT_BUILD=1`, every Family test fails if any request leaves 127.0.0.1 or any window opens.<br>**Tests:** the 9 that assumed the normal build now assert the pilot behaviour (quote text, source status, sources as text, `real-chart-off-*`) instead of failing. They are not skipped. | **Pilot build:** 137 passed, 0 failed, 13 skipped.<br>**Normal build:** 133 passed, 0 failed, 17 skipped.<br>The skips are by design: 11 single-viewport tests; 3 pilot-only tests × 2 projects on the normal build; 1 normal-only test × 2 projects on the pilot build. |

## Test results (local)

| Suite | Result |
|---|---|
| `npm run build:family-pilot` (clean `dist`) | exit 0; 0 TradingView hits; 0 maps; artifact manifest written |
| `npm run verify:family-pilot -- 1bd690d… 3e3252f7…` | `PILOT_ARTIFACT_VERIFIED` (all checks pass) |
| Family Playwright, **pilot build** (`FAMILY_PILOT_BUILD=1`; iPhone 13 emulated in Chromium + desktop Chromium) | **137 passed**, 13 skipped, **0 failed**; no request off 127.0.0.1 in any test |
| `npm run build:public-family` (normal, clean `dist`) | exit 0; the opt-in chart is present (2 client files) |
| Family Playwright, **normal build** | **133 passed**, 17 skipped, **0 failed** |
| `npx vitest run` | 35 files, **220 passed** |
| `next build` (canonical) | exit 0, 77/77 pages |
| `npx tsc --noEmit` (src) | 0 errors |
| `npx eslint src e2e` + new scripts | 0 errors, 1 pre-existing warning (canonical `worlds-fair/desk`) |
| `npm audit --omit=dev --audit-level=high` | exit 0 |
| `npm audit` (all) | 4 moderate: the `@solana/web3.js` chain, canonical only, deferred |

**Not run here:**
- Windows (the owner's procedure);
- real WebKit (CI runs it on the normal build);
- physical phones;
- screen readers.

## Still open (explicit, not waived)
- **F8:** accepted temporarily for supervised local testing.
- **F16:** security headers and canonical bundle isolation. **Blocker before any public hosting.**
- **Pinned Windows guard:** unchanged; keeps failing with `UNTESTED_CHANGE` by design.
- **Hosted contract observation:** probes the live site, not this branch.
- **Private contacts:** the safeguarding and owner contact details stay with the owner, not in the repository.
- **Owner approval:** the Windows re-validation and the written approval are still the owner's.
