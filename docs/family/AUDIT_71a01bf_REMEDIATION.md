# Remediation of the independent audit of `71a01bf` (verdict FIX_BEFORE_PILOT)

**Branch:** `claude/family-ux-overhaul-2026-11-16` (draft PR #127). Stabilisation sprint, not a redesign.
**Unchanged:** the pinned Windows pilot guard, the CI workflows, the deploy configuration, the market-data switch (still DISABLED), the 24 interactive lessons, the separate ledgers and the simulated Parent safeguards.

**Status values:**
- **FIXED:** changed and covered by a regression test that fails on `71a01bf` and passes now.
- **PARTIAL:** improved, with a stated limit.
- **DEFERRED:** needs an owner decision or is out of scope, with the reason given.
- **NOT_VERIFIED:** could not be checked in this environment.

## Remediation matrix

| # | Sev | Finding | Status | What changed | Evidence |
|---|---|---|---|---|---|
| F1 | P1 | Critical advisory: `react-server-dom-webpack` 19.2.8 (RCE in React Server Components) | **FIXED** | **Verified** against the npm registry advisory API (`/-/npm/v1/security/advisories/bulk`, which mirrors GHSA): GHSA-xqc2-xf4c-x3h3 affects ≥19.2.0 <19.2.9. GitHub's global advisory API is not reachable from this session.<br>**Bumped (patch only):** `react`, `react-dom` and `react-server-dom-webpack` 19.2.8 → **19.2.9**; `next` 16.4.3 → **16.4.6**, clearing seven moderate GHSAs (≤16.4.4).<br>**Overrides:** `fflate` → **0.7.5** (GHSA-px8p-9vwx-vf98, via `vinext` → `@vercel/og` → `satori`) and `fast-uri` → **3.1.9** (three GHSAs, via `webpack`).<br>**Kept:** `vinext` 1.0.1, because 1.4.x requires React 19.3 and still ships the vulnerable `fflate`. | `npm audit --omit=dev --audit-level=critical` exits 0, and so does `--audit-level=high`. No security check was suppressed. |
| F12 | P3 | Canonical `next build` exits 1 on the advisory gate | **FIXED** | Resolved with F1. | `next build`: 77/77 pages generated, **exit 0**. `build:public-family`: exit 0. |
| F2 | P1 | Double-click on Paper buy executes two trades | **FIXED** | **Two guards:**<br>(1) The ledger: a trade carries `expectedNextId`, the ledger version the Child saw, and the reducer refuses it if another trade has landed since.<br>(2) The button: a second click within 700 ms is ignored, using the event's own timestamp, and both buttons briefly show "Bought" or "Sold".<br>A deliberate later identical trade still works. The same applies to Paper sell. | Unit: `family-audit-regressions.test.ts` "F2". Browser: `family-audit-71a01bf.spec.mjs` "F2", which double-clicks buy and sell and expects exactly one trade each, then makes a deliberate repeat. |
| F3 | P2 | "Recent paper activity" shows the oldest trades | **FIXED** | Receipts are stored newest first, so the desk shows `filter(company).slice(0, 3)`. | Browser "F3": five trades at $100–$140 → $140, $130, $120. Unit "F15" pins the newest-first order. |
| F4 | P2 | Parent cannot tighten the Key after approved exceptions exceed the period | **FIXED** | A period limit below what was already spent is accepted: history is kept, the remaining period is clamped to 0, and every Key change still makes open requests stale. The other rules still apply (whole credits 1–100, per-choice ≤ period, at least one company). The page explains "already used N… no more choices alone until it resets" before saving, and the result message says so after. Nothing is widened silently. | Unit "F4": 40 + 45 approved and used → Key 5/60 accepted, remaining 0, a 5-credit choice goes to the Parent. Browser "F4 + F13". |
| F5 | P2 | Pilot plan gaps | **FIXED (drafts)** | New drafts in `docs/family/pilot/`: parent consent, child assent (10–16), neutral facilitator script with hint levels, pseudonymous observation template, retention and consent handling (30 days after the report, consent stored separately), safeguarding and incident procedure, invented practice price cards. The plan was updated to match. **These remain drafts pending owner approval: no recruitment and no sessions.** | Documents in `docs/family/pilot/` and section 11 of `FAMILY_PILOT_PLAN_DRAFT_20261128.md`. |
| F6 | P3 | Rounding creates phantom gains | **FIXED** | **Exact accounting:** a trade's value (price in cents × shares in hundredths) is an exact number of hundredths of a cent. Cash, cost basis and realized results are kept in those units (`state.exact`). The cents fields are display mirrors, rounded once. Only the proportional basis of a partial sell is divided, and it is rounded to 1/100 of a cent, not to the cent. | Unit "F6": 200 × 0.01 at $1.49, then a sell of 2.00 → realized **0**; the reverse also gives 0. 3,000 random sessions of 30 steps: cash + basis − realized = $1,000.00 **exactly** at every step, nothing negative, and no basis left at zero shares. |
| F7 | P3 | "Save for a goal" contradicts its numbers; ties saving to the Key | **FIXED** | The savings activity uses the story's own 20 set aside (`assumeSaved`), so it is 40 needed everywhere. The wording no longer links saving to My Key: "Saving is your own plan; My Key is only about practice choices." | Unit `family-lesson-interactions.test.ts` (40 needed; 2 periods = 20, 3 periods = 14). Browser test in `family-story-journey` "interactive lesson" updated to the corrected numbers. |
| F8 | P3 | Desktop trade desk scrolls inside the page | **PARTIAL** | After "Save this price", the desk scrolls itself so the Buy button is centred, and the position and recent activity sit right below it. The desk still has its own scroll area on desktop: its content is 1,413 px in a 766–866 px area at 1280×800 / 1280×900. Collapsing the saved price would remove the inner scrolling, but it would hide inputs children use again, so it is left for a possible owner design decision. | Browser "F8/F9/F10/F11": Buy is in view after saving. Measurement recorded above. |
| F9 | P3 | Out-of-range price gives no message | **FIXED** | Visible message "more than the maximum of $1,000,000.00". The reducer also refuses it (`MAX_PRICE_CENTS`). | Browser "F8/F9/F10/F11". Unit "F9/F10". |
| F10 | P3 | No lower bound on the quote date | **FIXED** | Prices older than 30 days are refused by the page (with an explanation and the earliest allowed date) and by the reducer (`MAX_QUOTE_AGE_DAYS`). Future dates show a message too. | Unit "F9/F10": 1990-01-01, 0001-01-01 and a date 31 days old are refused; exactly 30 days is accepted. Browser "F8…F11". |
| F11 | P3 | "Today" computed in UTC | **FIXED** | "Today" and the default date use the device's local date (`localToday()`), not `toISOString()`. | Browser "F8…F11": the default date equals the browser's local date. *Not tested in UTC+1 between 00:00 and 01:00 on real hardware* (NOT_VERIFIED for that exact window). |
| F13 | P3 | Accessibility: list structure on `/try/parent/key`; 16 px checkboxes | **FIXED** | The "Right now" list items are now direct `div > dt + dd` groups (`Stat` takes a `className`). Checkboxes are 20 px, and each sits inside a full-width label at least 48 px tall, which is the effective tap target. | Browser "F4 + F13": no stray children in the list; every company label ≥ 44 px tall. axe-core was not re-run here (NOT_VERIFIED by axe). |
| F14 | P3 | Paper reset without confirmation | **FIXED** | "Restart paper portfolio" opens a confirmation (`role="alertdialog"`) with "Yes, restart" or "Keep my portfolio". | Browser "F14". Two older tests now click the confirm button. |
| F15 | P3 | Receipt history silently truncated at 100 | **FIXED** | The activity list says "Showing the latest 100 paper trades… your totals still include them" when older trades were dropped. Totals use the exact ledger, never the receipts. | Unit "F15" (105 trades → 100 kept, newest first, truncation detectable). Browser: NOT_VERIFIED, because 101 trades in a browser is slow; the unit test covers the logic. |
| F16 | P3 | Defence in depth | **PARTIAL** | **Fixed:** the reducer accepts a "licensed" price only if the bundled snapshot is `APPROVED_SNAPSHOT` and holds exactly that symbol, price and date. With the shipped `DISABLED` snapshot it refuses everything, whoever calls it.<br>**Deferred to the owner:** security headers (CSP, frame options, referrer policy) and removing unused canonical chunks from the Family artifact. Both change deploy or build configuration, which this sprint must not touch without approval. | Unit `family-real-market-sandbox.test.ts`: the shipped snapshot refuses, and an approved snapshot accepts only its own exact quote. |
| F17 | P3 | Test environment not reproducible | **FIXED** | `@playwright/test` 1.63.0 is a declared devDependency, so `npm ci && npx vitest run` passes without ad-hoc installs. CI workflows unchanged. | `npx vitest run`: 33/33 files, 212/212 tests. |

## Separate items (not product findings, not waived)
- **Pinned Windows pilot guard:** unchanged. It keeps failing with `UNTESTED_CHANGE` by design. Not repinned, widened or bypassed.
- **Hosted Family contract observation:** pre-existing. It probes the live hosted site, not this branch.
- **Remaining moderate advisories (DEFERRED):** `@solana/web3.js` and its dependencies (`jayson`, `stream-json`, `uuid`). They are used only by the canonical World's Fair desk, not the Family app, and the fix is a breaking major upgrade (3.x) that needs its own review.
- **Licensed market data:** still a separate owner gate. The snapshot stays `DISABLED`.

## Tests run for this candidate (local)

| Suite | Result |
|---|---|
| `npx vitest run` | 33 files, **212 passed** |
| `npx tsc --noEmit` (src) | 0 errors |
| `npx eslint src e2e` | 0 errors, 1 pre-existing warning (canonical `worlds-fair/desk`) |
| `next build` (canonical) | **exit 0**, 77/77 pages |
| `npm run build:public-family` | **exit 0** |
| Family Playwright (iPhone 13 emulated in Chromium + desktop Chromium) | **125 passed, 11 skipped (by design), 0 failed** |
| `npm audit --omit=dev` | 0 critical, 0 high, 4 moderate (`@solana` chain, deferred) |

**Not run here:**
- real WebKit (CI runs it);
- Windows;
- physical phones;
- screen readers;
- axe on dynamic states;
- an EDGAR cross-check.

**Tests changed because behaviour changed on purpose:**
- the reset tests (F14);
- the "Save for a goal" numbers (F7);
- the licensed-snapshot unit test (F16).
EOF
echo ok