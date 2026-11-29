# Re-validating the exact pilot candidate on Windows (owner procedure, DRAFT)

**Why this exists**
- The pinned Windows pilot guard (`apps/web/scripts/family-v3-local-pilot.ps1`, tested commit `2c96955…`) refuses every later product change with `UNTESTED_CHANGE`.
- That is its job, and it is **not** modified, bypassed or repinned by this branch.
- This procedure is how the owner checks the **exact** final candidate on Windows before any family session.
- It is separate from CI and needs the owner's explicit approval at the end.

**Who runs it:** the owner, or someone the owner names, on the Windows PC that will host the session.
**What it does not do:** deploy, publish, recruit, or change the guard. Any future change to the guard is a separate, reviewed decision.

## 1. Fix the candidate
1. Write down the candidate SHA from the PR comment, for example `abc1234…` (full 40 characters).
2. In PowerShell, using a **fresh** folder:
   ```
   git clone https://github.com/Faadil1/cresco.git cresco-pilot-check
   cd cresco-pilot-check
   git checkout <full candidate SHA>
   git rev-parse HEAD
   git status --porcelain
   ```
   `git rev-parse HEAD` must print exactly the candidate SHA, and `git status --porcelain` must print nothing.

## 2. Build the supervised pilot configuration
```
cd apps\web
npm.cmd ci --no-audit --no-fund
npm.cmd audit --omit=dev --audit-level=high
npm.cmd run build:family-pilot
```
- `npm audit` must report no high or critical advisories.
- The build must end with `CRESCO_FAMILY_PILOT_BUILD=1 (no third-party chart, hypothetical prices only, outside links as text)`.
- Just before that line, the build prints `PILOT_BUNDLE_SCAN … tradingviewHits=0 pilotMarker=true`. The build **fails by itself** if any file in `dist\client` or `dist\server` mentions TradingView in any letter case, or if the pilot wording is missing. It removes source maps from the pilot output first, because they embed whole original source files.
- Independent check of **both** bundles, **all** file types, ignoring letter case (PowerShell's `Select-String` ignores case by default). This must print nothing:
  ```
  Get-ChildItem dist\client, dist\server -Recurse -File | Where-Object { $_.Extension -notin ".woff", ".woff2", ".sqlite", ".sqlite-wal", ".sqlite-shm" } | Select-String -Pattern "tradingview" -List | Select-Object -ExpandProperty Path
  ```
- And no source maps may remain. This must print 0:
  ```
  (Get-ChildItem dist -Recurse -Filter *.map).Count
  ```

## 3. Start it locally only
```
npm.cmd run start:vinext -- --ip 127.0.0.1 --port 3100
```
Open `http://127.0.0.1:3100/try` in the browser and on the device that will be used in sessions.

## 4. Manual checklist
Keep the browser's DevTools → Network open throughout, and record each result on paper.

| # | Check | Pass when |
|---|---|---|
| 1 | Onboarding: choose a goal, open Home | Home shows the goal |
| 2 | Finish one Child lesson (answer wrong once, then right) | A hint appears; the lesson completes once |
| 3 | Story company: a bigger choice → Parent approves once → use it | One receipt; the Key is unchanged |
| 4 | Real companies: Apple → reason → source → $200.00 today → buy 0.25 | The source list offers **only** "Hypothetical practice price"; the quote and the trade say "invented, not a real price"; cash is $950.00 |
| 5 | Double-click Paper buy, hold Enter on Paper buy | Each makes exactly one trade |
| 6 | Every real company's steps 1–2, and "Sources and limits" | "Charts are turned off in this supervised session"; no chart button or chart instructions; outside sources (SEC filings, the company's site) shown as text with "(not opened in this supervised session)"; no clickable outside link |
| 7 | Restart paper portfolio: Escape cancels, focus returns; Yes restarts | As described |
| 8 | Parent: My Key, set 5 per choice and a period below what was used | Accepted, with "0 left" and no "resets" promise |
| 9 | Finish one Parent lesson | Parent progress +1; the Child, the Key and the ledgers are unchanged |
| 10 | Network panel during 1–9 | **No request to any host other than 127.0.0.1** |
| 11 | Refresh the page | Everything resets (expected) |

**Optional automated check** (if Playwright browsers are installed on that PC). Stop the server from step 3 first (Ctrl+C), because the test starts its own:
```
npm.cmd install --no-save @playwright/test@1.63.0
npx.cmd playwright install chromium
$env:FAMILY_PILOT_BUILD = "1"
npx.cmd playwright test --config playwright.family-public.config.mjs --project public-family-desktop e2e/family-pilot-readiness.spec.mjs --trace off
```

## 5. Owner decision (explicit and written)
Record privately, not in the repository:
- the SHA;
- the date;
- the Windows version and browser;
- the checklist results;
- the name of the person who ran it.

Then decide one of:
- **APPROVED for supervised local sessions on this exact SHA**; or
- **NOT APPROVED**, with the reasons.

A later commit, even a documentation-only one, means repeating this procedure for the new SHA, or recording why the change cannot affect the session.

**The pinned CI guard is still not changed by this decision.** If the owner later wants CI to pin this candidate, that is a separate, reviewed change after this procedure has passed.
