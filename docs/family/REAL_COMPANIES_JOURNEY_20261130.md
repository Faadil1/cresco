# Real companies: guided five-screen journey (review branch)

**Branch:** `claude/family-real-companies-journey`, based on exactly `9437bf0ce454fde0c3ffd4374f561387c9bfa5a3`.
That validated candidate and draft PR #127 are unchanged.

**Founder approval:**
- the start screen and the five-step structure;
- one address per step;
- Paper sell opens the company's trade screen;
- external price sources are explained in the normal build only.

**Not done:** merge, deployment, recruitment, paid services, or any change to CI workflows, the pinned Windows guard or deployment settings.

## Structure

| Address | Screen | One objective | Continue unlocks when |
|---|---|---|---|
| `/try/explore/real` | Start (compact) | Choose a company. Each card shows progress, a resume button, and "Update price" / "Outcome" when held. A paper-dollars strip holds paper activity and Restart. | – |
| `…/<company>/understand` | 1 Meet the company | What it does, how money comes in, who pays, official SEC results, the "Try it" question, and what could go wrong | Always |
| `…/<company>/reason` | 2 Why would someone choose it? | The existing reason choices and feedback, plus a research question | A reason is chosen |
| `…/<company>/price` | 3 Find and save a price | Price, date and source. **Normal build:** where a real price is published, plus the optional chart. **Pilot:** "your facilitator's card", with charts off | A valid price is saved |
| `…/<company>/trade` | 4 Practice a paper trade | Quantity, Paper buy and Paper sell, the position, and the last 3 trades | At least one trade or holding |
| `…/<company>/outcome` | 5 Understand what changed | A second price (same day accepted), "Why did it change?", a celebration of what was understood, and small paper numbers | Last step |

**Frame:** each step screen uses the lesson frame:
- a close button back to the start screen;
- a compact header ("Apple · Step n of 5");
- a five-part progress bar, where done and open steps are links and locked steps are marked;
- one illustrated card that opens with a story line;
- Back and Continue pinned to the bottom of the window;
- a "Your notes" card on desktop (reason, saved price, paper shares, change company).

**Not repeated:** the large banner appears only on the start screen.

**Navigation rules:**
- **Locked steps:** a later step that is not unlocked, whether reached by link, browser Back or a typed address, shows a card naming the step it waits for, with a button there. Paper buy is never shown disabled with no way forward.
- **Resume:** a returning Child lands on the first open step that is not done. Once everything has been practised, they land on the paper trade desk. Repeat trades, sells and new prices never repeat the lessons.
- **Kept values:** reasons, typed prices, dates, sources and quantities are kept per company in memory. They survive Back, Forward, the progress bar and switching company. A full page load resets them, as before.
- **Restarting the paper portfolio** keeps reasons and steps 1–2, and clears prices, trades and the outcome answer.

## Scrolling (measured, normal build, same journey before and after)

Before is `9437bf0` (one page with a desk that scrolls inside it). After is this branch (one screen per step). Each cell shows the page scroll from top to bottom plus any scrolling inside the page, in px. Viewports: desktop 1280×900; iPhone 13 emulated (390×664).

| Stage | Desktop before | Desktop after | iPhone before | iPhone after |
|---|---|---|---|---|
| Arrival / start screen | 1,520 + **547 inner** | 102 | 2,135 | 822 |
| Meet the company | (same page) | 293 | (same page) | 840 |
| Reason chosen | 1,660 + **365 inner** | 2 | 2,263 | 418 |
| Price saved | 1,660 + **462 inner** | 231 | 1,137 | 728 |
| After a trade | 1,762 + **575 inner** | 2 | 1,391 | 431 |
| After explaining | 2,007 + **575 inner** | 400 | 1,619 | 1,047 |
| **Longest scroll a Child faces** | **2,582** | **400 (−85%)** | **2,263** | **1,047 (−54%)** |
| Elements scrolling inside the page | 1 (the desk) | **0 on every screen** | 0 | 0 |

**Notes on these numbers:**
- **Pilot build:** the after numbers are close or lower, e.g. a desktop price screen of 151 and an iPhone price screen of 624, because there is no chart and no source explanation. The full measurements are in the evidence below.
- **Educational content was not removed** to reach these numbers. The SEC results, the "Try it" question, the risks and the celebration are all kept.
- **The longest phone screen** is the outcome after explaining (2.6 screens). It holds the explanation, the celebration and the paper numbers.
- **Continue is always in view:** Back and Continue are pinned to the bottom of the window, so they never need scrolling.

**Screenshots** are in [`real-companies-journey-2026-11-30/`](real-companies-journey-2026-11-30/):
- `before/`: three stages of the old page, desktop and iPhone;
- `after/`: start screen plus five steps, normal build;
- `after-pilot/`: the same, pilot build;
- `*-sheet.jpg`: side by side.

These are full-page captures, so the pinned Back/Continue bar appears where it sits at that scroll position.

## Safeguards (unchanged)

- **Paper ledger:** the reducer is unchanged. That covers exact hundredths-of-a-cent accounting, required `expectedNextId`, the 700 ms button lock, held-key repeats being ignored, the price limit, the 30-day date window, sources per build, the receipt cap and the disabled licensed snapshot.
- **Reason before a paper buy:** the trade screen is locked without a reason, and Paper buy itself still checks it.
- **No trade without a saved, valid price:** the trade screen is locked until the ledger has accepted a quote.
- **Separate books:** paper dollars and pretend credits stay apart. The journey never touches the practice reducer, My Key or Parent approvals.
- **Pilot:**
  - "Hypothetical practice price" is the only source;
  - there is no chart;
  - outside sources are shown as text;
  - no request leaves 127.0.0.1;
  - TradingView appears nowhere in either bundle;
  - the manifest and verifier work as before.
- **Normal build:** apart from this journey (and the Portfolio "Paper sell" link), nothing changed.

## Validation (local, commit `273a24b`; later commits are documentation only)

| Check | Result |
|---|---|
| `npx vitest run` | 36 files, **226 passed**. New `family-real-journey.test.ts` covers the gates, resume point, kept drafts, restart and new-session resets, and the routes. |
| `npx tsc --noEmit` (src), `npx eslint src e2e` | 0 errors. The 1 warning is pre-existing (canonical `worlds-fair/desk`). |
| `npm run build:public-family` (clean) | exit 0 |
| Family Playwright, **normal build** (iPhone 13 emulated in Chromium + desktop Chromium) | **140 passed, 14 skipped, 0 failed** |
| `npm run build:family-pilot` (clean) | exit 0. `PILOT_BUNDLE_SCAN files=433 sourceMapsRemoved=275 tradingviewHits=0 pilotMarker=true` |
| Family Playwright, **pilot build** (`FAMILY_PILOT_BUILD=1`; every test also fails on any request off 127.0.0.1) | **144 passed, 10 skipped, 0 failed** |
| `npm run verify:family-pilot` after the pilot run | `PILOT_ARTIFACT_VERIFIED` |
| Journey walkthrough, both builds, desktop and iPhone | 0 external requests; 0 elements scrolling inside the page |

**New navigation regressions** (`e2e/family-real-journey.spec.mjs`):
- all 20 addresses load, with one h1 and no inner scrolling;
- unknown addresses return 404;
- a fresh session locks every step after step 1;
- Back sits in the same place on all five screens, and Back walks the steps back to the start screen;
- Continue opens only what has been earned;
- resume points update as steps are done: understand → reason → trade → outcome → trade;
- repeat buys and a sell work on one screen;
- a new price can be saved from the start screen;
- the celebration names the Child's reason and contains no performance language;
- Portfolio "Paper sell" opens that company's trade screen;
- pretend credits stay at 100.

**Existing tests that changed** (same checks, new screens):
- **#130 P2:**
  - the trade being locked replaces the disabled-buy check;
  - cash is read on the outcome or start screen.
- **#132 P0:** the out-of-order path is now "a jump ahead is never a dead end": keyboard-only on desktop, tap on phones. Typed price and quantity survive Back/Continue and a company switch.
- **#135:** the five-step path with done and unlocked states.
- **#136:** Shopify step by step, including a **same-day second price**.
- **F2 / F14 / N5:** restart lives on the start screen. Focus handling is unchanged.
- **A3:** browser Back/Forward between steps, and the resume point.
- **A10:** keyboard through Continue, the reason and the price.
- **Pilot sweep:** it now also covers the five step addresses.

**Not run here:**
- real WebKit (CI runs it on the normal build);
- Windows;
- physical phones;
- screen readers.
