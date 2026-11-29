# Supervised pilot readiness: evidence matrix (re-audit of `46443f0`)

**Starting point:** the re-audit of `46443f00dad2d3b53d010fa08a1bf92344204dd3` returned **ACCEPT_FOR_SUPERVISED_LOCAL_PILOT_REVIEW**. This sprint keeps that milestone and addresses N1–N9 only. It is not a redesign.

**Not done in this sprint:** no recruitment, no family sessions, no merge, no deployment, no paid services. Automatic market data stays DISABLED. The pinned Windows guard and the CI workflows are not modified.

## N1–N9

| # | Requirement | Status | What changed | Evidence |
|---|---|---|---|---|
| N1 | TradingView unavailable in the supervised pilot; no third-party requests in the pilot journeys | **DONE** | **Build:** new script `npm run build:family-pilot` (`scripts/build-family-pilot.mjs`), the public Family build with `NEXT_PUBLIC_CRESCO_FAMILY_PILOT=1`.<br>**Chart:** in that build the chart component is chosen at build time (`TradingViewOnDemand = FAMILY_PILOT_BUILD ? ChartsOffForPilot : TradingViewLive`), so the live chart is dropped and no consent button exists. The source picker defaults to "Hypothetical practice price".<br>**Normal builds:** unchanged; the chart is still opt-in. | The pilot bundle has **0 files** containing "tradingview", in both `dist/client` and `dist/server`; the normal build still contains it. `e2e/family-pilot-readiness.spec.mjs` "N1", run against the pilot build with `FAMILY_PILOT_BUILD=1`, covers onboarding, a lesson, a decision with approve-once, the real company (charts off for all four companies, a hypothetical-price buy) and a Parent lesson, with **zero requests off 127.0.0.1**: phone emulation and desktop both passed. |
| N2 | Incident records separate from notes and consent; distinct retention proposal; no compliance claim | **DONE (draft)** | `pilot/05` defines three stores: A consent, B notes, C safeguarding incidents. Incident records have their own retention proposal: kept as long as the safeguarding contact judges necessary, reviewed at least every 6 months, and never deleted on the 30-day note schedule. Withdrawal does not auto-delete them. `pilot/06` routes incident notes to store C only. Both say they are not legal advice and claim no compliance. | `docs/family/pilot/05_…`, `06_…` |
| N3 | Strictly recording-free; documents aligned | **DONE (draft)** | Consent: the optional recording box is removed and "nothing is recorded" is stated. The assent form, facilitator script ("No recording of any kind"), observation template ("Recording: None"), retention document and plan all agree. | The documents changed. A grep finds no remaining offer of recording. |
| N4 | Honest "Hypothetical practice price" source; provenance kept in receipts, holdings and history; cards and script updated | **DONE** | New source `Hypothetical practice price` (`HYPOTHETICAL_REFERENCE`). The quote shows "(INVENTED, NOT A REAL PRICE)". Every receipt keeps the reference. The desk activity, paper history, holding line and Portfolio history all name it. The price cards and script use it. | Unit "N4" (quote, receipt and holding provenance). Browser "N4" (quote, desk activity, holding, history). |
| N5 | Reset dialog: focus on open, keyboard, Escape, focus restoration | **DONE** | On open, focus goes to "Keep my portfolio". Tab and Shift+Tab cycle between the two buttons. Escape cancels. Focus returns to "Restart paper portfolio" after cancel or confirm. `aria-haspopup`, `aria-describedby` added. | Browser "N5": a keyboard-only open, Tab, Shift+Tab, Escape and confirm, with the focus asserted at each step. |
| N6 | Remove misleading "period resets" | **DONE** | The Key messages now say "unless you raise the period limit on purpose. Periods do not reset by themselves in this practice." No other screen mentions an automatic reset. | Source grep. Unit "F4" and browser "F4" still pass with the new wording. |
| N7 | Development-only advisory | **DONE** | `vitest` ^5.0.1 → ^5.0.5 (resolved 5.1.2; GHSA-qxg6-89mg-rqv8 and GHSA-xp26-3454-mjgp), `eslint-config-next` 16.4.3 → 16.4.6, and non-breaking `npm audit fix` for the transitive `zod` (high, GHSA-mrhx-c7xc-m3w5) and `minimatch` (moderate). | `npm audit` on **all** dependencies: 0 critical, 0 high, 4 moderate. The 4 are the `@solana/web3.js` chain, canonical World's Fair only, where the fix is a breaking major upgrade; they stay deferred. |
| N8 | Explain display rounding without changing exact accounting | **DONE** | The paper portfolio says: "Amounts are shown rounded to the cent. The paper ledger keeps exact amounts, so a total can differ from the sum of rounded lines by a cent." The desk says the same in short. The ledger is unchanged (exact hundredths of a cent). | Browser "N4" asserts the note. The conservation tests (F6) are unchanged and pass. |
| N9 | Valid intent and version required for every paper trade; rapid clicks, held Enter, keyboard, deliberate repeats | **DONE** | `expectedNextId` is **required**: a trade with none, a stale one, a non-integer or a replayed one is refused by the reducer. Buttons ignore auto-repeated Enter or Space (`event.repeat`), alongside the click guard and the brief disable. | Unit "N9" (missing, stale, NaN, 1.5 and replay all refused; a valid one accepted once). Browser "N9": held Enter (×9 keydowns) gives 1 trade; a burst of 4 clicks gives 1; Space gives 1; a deliberate click gives 1. Total 4 shares, $600.00 cash. |

## Carried over (explicit, not waived)

| Item | Status |
|---|---|
| **F8:** the desktop desk scrolls inside the page | **Accepted temporarily** for supervised local testing (owner decision). Unchanged. |
| **F16:** security headers and canonical bundle isolation | **Blocker before any public hosting.** Not addressed here, because they change deploy and build configuration. The licensed-price reducer guard from the previous sprint remains. |
| **Pinned Windows pilot guard** | **Unchanged.** It keeps failing with `UNTESTED_CHANGE` by design. Re-validating the exact candidate is a separate owner procedure: `PILOT_CANDIDATE_REVALIDATION_PROCEDURE.md`, which needs explicit approval. |
| **Hosted contract observation** | Pre-existing. It checks the live hosted site, not this branch. |
| **Licensed market data** | A separate owner gate. The snapshot stays `DISABLED`. |
| **Private contact details** | The safeguarding and owner contacts are **not** in the repository. The owner keeps them privately. |

## Test results (local, this candidate)

| Suite | Result |
|---|---|
| `npx vitest run` | 33 files, **214 passed** |
| `npx tsc --noEmit` (src) | 0 errors |
| `npx eslint src e2e` | 0 errors, 1 pre-existing warning (canonical `worlds-fair/desk`) |
| `next build` (canonical) | **exit 0**, 77/77 pages |
| `npm run build:public-family` | **exit 0**; the opt-in chart is still present |
| `npm run build:family-pilot` | **exit 0**; **no TradingView reference** in the client or server bundle |
| Family Playwright, normal build (iPhone 13 emulated in Chromium + desktop Chromium) | **131 passed, 13 skipped, 0 failed.** The skips are by design: the 11 tests limited to one screen type, plus the 2 pilot-only tests. |
| Family Playwright, **pilot build** (`FAMILY_PILOT_BUILD=1`, `family-pilot-readiness`) | **8 passed** (phone emulation + desktop), including the zero-third-party pilot journey |
| `npm audit` (all dependencies) | 0 critical, 0 high, 4 moderate (deferred `@solana` chain) |

**Not run here:**
- real WebKit (CI runs it on the normal build);
- Windows (see the re-validation procedure);
- physical phones;
- screen readers.
