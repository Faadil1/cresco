# Cresco Family: design decision record, illustrated adventure (issue #135)

Date: 2026-11-28. Status: **Home and Learn implemented, awaiting founder visual approval.** Explore, Portfolio and Parent have **not** been redesigned yet (on purpose: the founder asked to approve Home and Learn first).
Baseline: `0c775ea09a36bd9f8db0693c9afc8ed9bcc1fb31` on draft PR #127. No merge, no deploy.

## Reference
The founder supplied the five-screen concept board in the session chat. It could not be saved into the repository, so it is **not** committed; this record describes it in words. It was used as an art-direction reference only, not as a product spec or as data. Fidelity is judged by eye against the board, not by CI.

## Decisions
| # | Decision | Why |
|---|---|---|
| D1 | **Family-scoped tokens** in `globals.css` (`.cresco-family-app`): ivory `#fff9ec`, deep ink `#102d36`, forest `#147b56`, mint `#ddf5e8`, action violet `#5936c7`, soft lavender `#eee8fc`, sky `#dcebfa`, amber `#f6c76a` (fills only). The canonical site keeps its palette. | One visual language for every Family page without touching the canonical site. Ink, forest and violet each pass WCAG AA (4.5:1) on ivory and white. |
| D2 | **Nunito** (rounded, OFL-1.1) self-hosted through `@fontsource-variable/nunito`, loaded only in `/try`. | The board's rounded, friendly type. Bundled with the Worker: no font CDN, no runtime external request. |
| D3 | **Original SVG illustrations** in `illustrations/adventure.tsx`: the young explorer, the mountain landscape with a goal flag, three chapter landscapes (meadow, high street, peaks), chapter emblems and a new glass goal jar. All decorative art is `aria-hidden`; the jar keeps its real text alternative. | The board's warmth and the trail metaphor, drawn for Cresco. No third-party or copied assets, no external images. |
| D4 | **Home:** a violet illustrated welcome titled by the *actual* goal ("On the trail to your new bike"), the goal jar with the real saved/target and percentage, one next mission with one primary button, the five-step loop as a short trail, then credits and My Key. Desktop: full-width banner with the explorer, mission and goal cards overlapping its lower edge. | Matches the board's hero, jar and mission. No invented child name, avatar or notification bell. |
| D5 | **Learn:** one continuous illustrated trail in three chapter landscapes, a wooden-sign header per chapter, a winding dashed path, round stops (done = forest check, next = violet play with a soft pulse, open = number) and a label beside each stop. Desktop adds a sticky companion column: Up next with the landscape, plus "Why these lessons?" with the goal jar and per-chapter progress. | The board's adventure trail, with all 17 lessons and every stop open. The trail is still three ordered lists of real links, so keyboards and screen readers read it as a list. |
| D6 | **Shell:** the existing Cresco wordmark plus a small "Family" label. Violet active states in the side rail and bottom bar. Same five tabs (Home, Learn, Explore, Portfolio, Profile) and the same Parent switch. | The board's tabs replace Profile with Parent; #135 says to keep the existing navigation. |

## Deviations from the concept board (deliberate)
1. **English copy** throughout; the board is in French.
2. **No "Salut Alex", avatar, bell or notifications.** Home is titled by the chosen goal; nothing is invented about the child.
3. **No locked lessons ("Bientôt"), no "5 lessons" streak flame.** Every stop is open; progress is a plain count.
4. **Phones: mission before the goal jar.** The board shows the jar first. The existing acceptance tests (earlier founder rounds) require the mission button and the learning loop on the first iPhone screen, so the order on phones is welcome → mission → loop → goal jar. Desktop follows the board more closely (jar beside the mission).
5. **Tabs:** Profile stays; Parent stays behind the "Parent" switch.
6. **Trail order vs. "Up next":** the next lesson follows the goal's lesson path, which can sit in a later chapter (for the bike goal, chapter 3 "Practice with risk" comes before parts of chapter 2). This is unchanged behaviour; the board shows strictly sequential stops.
7. **Explore, Portfolio and Parent screens are not changed yet.** They pick up the new tokens and font only. The board's Costco photo, synthetic chart, "Cours de clôture" price and inconsistent paper valuation are **not** product behaviour and will not be copied.

## What did not change
Business logic, reducers, the 17 interactive lessons and their activities, objective-based completion, the blocked-buy recovery, both ledgers, simulated Parent safeguards (approve once, decline, stale), the DISABLED market-data snapshot, routes, allowlists, Workers and deploy configs. No network, storage, identity or analytics change.

## Evidence
`docs/family/ux-overhaul-2026-11-16/issue-135/before|after/` at 1440×900, 1280×800, 390×844 and 375×812 (Chromium, `deviceScaleFactor` 1, zoom 100%): fresh Home, fresh Learn, Home with a goal, a lesson, a finished lesson, Home and Learn after two lessons. `metrics.json` records page height and horizontal overflow (none). Script: `issue-135/capture-135.mjs`.

## Round 2 (2026-11-28): illustration depth and polish
Founder feedback: keep the palette, typography, desktop composition and illustrated trail; the illustrations needed more depth, personality and polish.

- **Lighting and depth:** every mountain has a lit face and a shadow face (light from the upper right), with snow caps, ridge lines and haze between layers. The sun has a glow; there are soft clouds and birds.
- **Foliage and ground:** two-tone pines with a lit edge, round trees in three canopy masses (one autumn variant), bushes with berries, rocks, flowers, grass tufts and ground shadows.
- **Explorer:** gradient clothes and skin, layered hair with a highlight, eyebrows, eyes with catch-lights, freckles, an open smile, a detailed backpack (pocket, buckle, rolled blanket), socks and boots. On Home the explorer stands on a small grassy knoll instead of floating.
- **Home landscape:** a second, nearer peak, a lake with ripples, a sandy trail with edges and pebbles, and a waving goal flag.
- **Chapter landscapes:**
  - Money basics: a river with ripples and a wooden bridge.
  - Companies and shares: a high street with a bakery (striped awning), a bike shop, a fruit stall, bunting, a lamp post and a cobbled street.
  - Risk and choices: lit peaks with a flag, a tent, a campfire and a lake.
  - All three are anchored to the top, so the landmark is always visible, and the scenery continues down without hard edges.
- **Trail and stops:** a sandy path with an edge, a centre line of pebbles and a soft shadow. Stops are glossy, with a top highlight and a pressed-button shadow. Chapter headers are wooden signs on a post, and each chapter's progress chip sits under its description.
- **Goal jar:** glass gradient, rim, a liquid surface and bubbles, coins with a sheen, and a lid with ridges.
- **Phones:**
  - The welcome text is kept above a fixed landscape band, with a soft text shadow, so white text never sits on light green.
  - The mission button and the learning loop still fit on the first iPhone screen, as required by test A2.

Still original SVG, still no external assets, and decorative art is still hidden from screen readers.

## Windows local review (founder's PC)
Run in PowerShell. Use these direct steps: the pinned V3 pilot launcher (`family-v3-local-pilot.ps1`) refuses this candidate by design (see PR #127), and its pinned commit is unchanged.
```
git fetch origin claude/family-ux-overhaul-2026-11-16
git checkout claude/family-ux-overhaul-2026-11-16
git pull --ff-only
git log -1 --format=%H
cd apps\web
npm.cmd ci --no-audit --no-fund
npm.cmd run build:public-family
npm.cmd run start:vinext -- --ip 127.0.0.1 --port 3100
```
Then open http://127.0.0.1:3100/try/home and http://127.0.0.1:3100/try/learn. State lives in memory, so a refresh starts a new family.
- **Phone view:** use Edge DevTools device mode (iPhone 12 Pro, 390×844).
- **Goal and progress:** to see Home with a goal and progress, start at http://127.0.0.1:3100/try, choose a goal and finish a lesson.

## Round 3 (2026-11-28): the approved identity on every screen
Founder approved Home and Learn after a Windows review, and asked to extend the identity to Explore, Portfolio and Parent, plus six improvements. Palette, typography and illustrated adventure unchanged.

| Request | What changed |
|---|---|
| **Same identity everywhere** | New original scenes (`illustrations/adventure-scenes.tsx`): a market street (story companies), a city with a shop, warehouse and van (real companies), a savings garden of coin stacks with sprouts (portfolios), a parent and child on a bench under a tree (Parent), and logo-free business tiles for Apple, Microsoft, Costco and Shopify (devices, cloud, warehouse, online shop). A shared `SceneBanner` replaces plain page titles: violet for the Child, calm lavender-to-mint with ink text for the Parent. Section switches (story or real, pretend or paper) became illustrated tiles. |
| **Onboarding and lesson screens** | **Welcome:** the mountain, explorer and goal-flag card. **Setup steps:** a small strip in which the explorer moves along the trail at each step. **Lesson headers:** the chapter emblem, "Chapter N · name" and a soft chapter landscape. **Lesson context panel:** the art on a meadow. **Progress bar:** done steps in forest, the current one in violet. |
| **Desktop gap between activity and buttons** | Back and Next now sit right under the activity on desktop. Phones keep them pinned to the bottom. The interactive page no longer forces a full-viewport height. Regression test: gap ≤ 24 px. |
| **Personalised order across chapters** | The Up next card says "Chapter N · name" and why: it is stop K of the goal's path, even though earlier chapters still have open lessons, and any stop is open. A "Show it on the trail" link jumps to the stop. The chapter that holds it shows "Your next stop is here". |
| **Real-company discovery** | Picture tiles for the four companies. A four-step path strip (Understand → Your reason → Price → Paper trade) driven only by real state (reason chosen, a price saved, a paper trade for that company); each step jumps to its place. On desktop, once a reason is chosen: "Ready: read the price, then try a paper trade". Everything else is unchanged: SEC facts, opt-in TradingView, the single reason state and the blocked-buy recovery. |
| **Polished, separate portfolios** | **Pretend:** an allocation ring and legend (saved, in practice, free; always 100 credits), holdings with art. **Paper:** total value with change since the start, an allocation bar and legend (cash plus each position, by value, or by cost when a price is missing, stated). Percentages use one decimal where needed, so they always add up. Positions show the typed price, date, source and "not verified", plus Paper buy and sell, a trade history and a simulation note. Never summed, no dollar amounts on the pretend page, no time series, gains not celebrated. |
| **Parent: mature and reassuring** | A calm banner, the simulation statement with a shield, and three columns. Needs you comes first, with the child's lesson progress. Then the goal, the learning path and Talk it through. Then My Key (permissions and limits), "Change the Key on purpose" and Activity. Then the loop, a tip and a timeline of activity. The request page and its approve-once, decline and stale behaviour are unchanged. |

**Deviations from the concept board (kept on purpose):**
- No avatar or child name; the Parent sees "Your child".
- No Costco photo: logo-free illustrations instead.
- No "closing price" or synthetic 1M/3M/1Y chart: the price is only what the child typed, and it is labelled.
- Profile stays a tab.

**Tests:**
- `e2e/family-acceptance-135.spec.mjs`, run on desktop and phone:
  - the Learn chapter explanation;
  - the desktop lesson gap;
  - the real-company path strip with a paper buy, books reconciling and staying apart;
  - Parent priorities and approve once;
  - a single h1, named images and no overflow on seven routes.
- Seven existing assertions were kept as they are. The UI was changed back to the wording they expect: "Interactive", "Change the Key on purpose", "Your learning path", "Your child decides alone up to N credits", "N of 7 Parent lessons done", the setup step 3 summary above the sticky button, and three overview groups.

**Screenshots:** `issue-135/r3-before` and `r3-after`, from `capture-135-r3.mjs`, at 1440, 1280, 390 and 375. The "before" Parent captures on phones are missing because the script clicked a hidden link in that run; the "after" set is complete, with no horizontal overflow.

## Round 4 (2026-11-28): product finishing (issue #136)
The founder approved the visual direction after a Windows review of `cb01e94`. Work was based on the written observations in #136; the founder's screen recording was not provided in this session and was not watched.

### Real companies: simpler path to a first paper buy
- **Desktop:**
  - The page is now two columns. The company facts and the reason sit on the left. On the right is a sticky **paper trade desk**: price entry, then the trade, then the held quantity, cost, value, change on paper, cash left and the last three paper trades. The child no longer scrolls between the price, the trade and the result.
  - "Explain the result" stays on the left, under the facts.
- **One reason prompt at a time:**
  - If the child starts the trade first, the choices appear at the trade, and step 1 shows "You are answering this next to the paper trade" with "Answer here instead".
  - If the child comes from step 1, the choices stay there and the desk only points to them.
  - Both places set the same, single state.
  - The blocked-buy recovery from #132 (inline keyboard recovery, jump and come back) is unchanged.
- **Learning order (all sizes):** what the company does, how money comes in, who pays, official SEC results, then the reason. The extra research question and "What could go wrong?" follow, and nothing was removed. On phones, "Next" now sits right under the reason and scrolls to step 2.
- **Measured** (`issue-136/measure-real-journey.mjs`, from opening Real companies to a first paper buy; test price $250.00):

| Width | Actions before → after | Scrolling before → after | Page height before → after |
|---|---|---|---|
| 1440 | 4 → 4 | 1479 → 1059 px (−28%) | 2936 → 2662 |
| 1280 | 4 → 4 | 1529 → 1109 px (−27%) | 2936 → 2662 |
| 390 | 5 → 5 | 2270 → 1269 px (−44%) | 2055 → 2055 |
| 375 | 5 → 5 | 2334 → 1317 px (−44%) | 2087 → 2087 |

  The number of actions is already the minimum: reason, (Next on phones), price, save, buy. An intermediate desktop layout scrolled only about 620 px, but it put the reason before the official results. That order was rejected so that no learning would be lost.

### Seven interactive Parent lessons
- **Where:** `src/lib/family-parent-lesson-catalogue.ts`, separate from the Child path. Each lesson has an objective, two different activities and the lesson's vetted check, with a hint for every wrong answer and free retries.

| Lesson | Activities |
|---|---|
| Money and family conversations | Choose an opening line; sort needs, wants and goals |
| Understand My Key | Sort what a child decides alone; sketch a month's plan on paper |
| Risk before permission | An "all in one company?" decision with invented numbers; sort savings, investments and tokens |
| Decide at the boundary | Evaluate an example request (approve once, decline, raise the Key); match each action to what it changes |
| Grow autonomy together | Respond to a practice loss; sort what can widen a Key |
| Digital safety | Sort what is safe to share; respond to an urgent fake message |
| Guide research | Answer "will it go up?"; sort facts from guesses |

- **Practice only:** every lesson says it is practice only. Completing one adds it to the Parent's own progress, once. It never changes the Key, a request, the Child's progress or either ledger.
- **Tests:** unit tests, plus a browser test that completes all seven with a wrong answer first while a request stays pending.

### Secondary screens and onboarding
- **Shared page heading** (decision, result, Parent request, My Key, Together): a card on desktop, with its artwork on a meadow tile.
- **Profile:** now opens with the illustrated banner.
- **Parent request:** the child's reason is shown as a quote.
- **Onboarding on desktop:** the page no longer stretches to full height, so Back and Next sit about 52 px under the choices. Phones keep them pinned to the bottom.

### Tests changed (behaviour intentionally changed)
- `family-real-world.spec.mjs`: the old assertion that the chart and the trade sit side by side was replaced. The new one checks that the desk is beside the facts and that the price comes before the trade.
- `family-story-journey.spec.mjs`: "Understand My Key" is now completed with the interactive helper. The Key and progress assertions are unchanged.

### Family pilot
See `docs/family/FAMILY_PILOT_PLAN_DRAFT_20261128.md`. It is a draft only: no recruitment and no sessions until the owner approves it.

### Still blocked or open
- **Licensed market data:** an owner gate (written rights and a price from Marketstack or Twelve Data). Not started here.
- **Pinned Windows pilot guard:** unchanged, so it keeps failing (`UNTESTED_CHANGE`) by design.
- **Hosted contract observation:** fails as before, because it checks the live hosted site, not this branch.
- **Founder recording:** not reviewed (not available in this session).

**Screenshots:** this round's "before" is `issue-135/r3-after` (same code as `cb01e94`). The "after" set is `issue-136/after`, at four widths, with no horizontal overflow.
