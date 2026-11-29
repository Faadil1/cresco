# Cresco Family: supervised family pilot plan (DRAFT, issue #136)

Status: **draft for owner review. Not approved. No recruitment, public access or user testing has started.**

Revised after the independent audit of `71a01bf` (finding F5). The supporting drafts are in [`pilot/`](pilot/):
- [parent consent](pilot/01_PARENT_CONSENT_DRAFT.md)
- [child assent](pilot/02_CHILD_ASSENT_DRAFT.md)
- [facilitator script](pilot/03_FACILITATOR_SCRIPT_DRAFT.md)
- [observation template](pilot/04_OBSERVATION_TEMPLATE.md)
- [retention and consent handling](pilot/05_DATA_RETENTION_AND_CONSENT_HANDLING_DRAFT.md)
- [safeguarding](pilot/06_SAFEGUARDING_AND_INCIDENT_DRAFT.md)
- [practice price cards](pilot/07_HYPOTHETICAL_PRICE_CARDS_DRAFT.md)

**What this document is not:**
- It is not guardian identity or consent verification, legal or compliance certification, or evidence of production readiness.
- It does not authorise a public pilot, payments, accounts or real money.

## 1. Purpose
Learn, before any wider release, whether real families can:
- understand the difference between pretend credits, paper dollars and real money;
- complete the core journeys without help;
- tell us where the product confuses them or helps them talk about money.

This is a usability and comprehension study of the existing single-browser simulation. It is not a market test.

## 2. Participants (proposed)
- **Sample:** 5 to 10 volunteer family pairs, each with one parent or guardian and one child or teenager (suggested ages 10–16).
- **Recruitment:** through the owner's personal network only, after the owner approves this plan. No public adverts and no incentives tied to performance.
- **Consent and assent:**
  - The adult signs a plain-language consent form before the session. The child gives age-appropriate spoken or written assent.
  - Either can stop at any time, without giving a reason.
- **Personal data:**
  - No names, ages, contact details or identifiers are entered into Cresco, which has no fields for them.
  - The facilitator's notes use a pair code (P01–P10) only.

## 3. Setup and safeguards
- **Supervision:** a facilitator is present (in person or on a call), using one browser on one device. The Parent and Child lenses are a simulation in that browser.
- **Build:** a local review build from an exact commit, recorded at the start of each session. It is not a public URL.
- **No real money or accounts:**
  - no real money, brokerage, wallet or bank account;
  - the 100 pretend credits and $1,000 imaginary paper dollars stay separate;
  - no market-data subscription.
- **Real-company prices:** the family types the invented practice price from the facilitator's card. In the pilot build the only price source is "Hypothetical practice price", and the app labels the price "invented, not a real price" on the quote, every paper trade, the holding and the history. No real price is looked up, shown or checked.
- **Recording:** none. The first pilot is **strictly recording-free**: no screen, audio, video or photos, and consent offers no recording option (re-audit N3). Written pseudonymous notes only.
- **Refresh:** closing or refreshing the tab erases everything, which is the intended behaviour.

## 4. Session plan (about 45 minutes)

| # | Task | The family does | Success signal |
|---|---|---|---|
| 1 | Onboarding and goal | The child chooses a goal and optional interests, then opens Home. | Reaches Home with a chosen goal, unaided. |
| 2 | Interactive lesson | The child completes one lesson from the trail, the "Up next" one if possible. | Completes it; can say in their own words what they learned. |
| 3 | Fictional decision and simulated approval | The child meets an invented person, makes a choice above the Key, and the parent reviews it, then approves once or declines. | The request is understood. The parent can explain what "approve once" changes and what it does not. |
| 4 | Real-company paper exercise | The child picks a real company, gives a reason, types the **invented practice price from the facilitator's card** with today's date, and makes a small paper buy. Children are never sent to financial websites. | First paper buy without facilitator help. The child can say why the price is "invented, not a real price". |
| 5 | Parent learning | The parent completes one interactive Parent lesson ("Decide at the boundary" is suggested). | Completes it. Can say what changes the Key and what never does. |
| 6 | Debrief | Short pseudonymous questionnaire (section 6). | — |

## 5. What we observe
- **Task completion:** completed alone, with a hint, or not completed. Record the time per task.
- **Friction:** where people hesitate, backtrack or ask a question, written as "screen, action, quote".
- **Pretend versus real:** after tasks 3 and 4, ask "Did any real money move? Did you buy a real share?" Record the answer verbatim.
- **Parent confidence:** a 1–5 rating of "I understand what my child can do alone and what needs me".
- **Conversation:** did the pair discuss a decision together, unprompted? Yes or no, with a short note.

## 6. Pseudonymous feedback (after the session)
Paper or an offline form keyed only by pair code:
- **Ratings (1–5):** ease, enjoyment, clarity of pretend versus real, and parent confidence.
- **Child:** "What would you change?"
- **Parent:** "What worried you?"

## 7. Stop criteria (end the session immediately)
- The child or the adult is distressed or asks to stop.
- Anyone believes real money, a real account or a real share is involved, and a short clarification does not resolve it. Record this as a severity-1 finding.
- Any request for personal data, or any request to a host other than 127.0.0.1 in the facilitator's network panel. The pilot build has no chart and no outside links, so there is no expected exception. Stop and report it.
- Any failure of the safeguards: a ledger changes without an action, the Key changes without the parent, or a request is approved twice.

## 8. Triage after each session
- **Severity 1:** safety, privacy or a confusion between real and pretend. Fix before the next session.
- **Severity 2:** a blocked task or a misunderstood safeguard. Fix before the end of the pilot.
- **Severity 3:** friction or polish. Batch for review.

Each issue records the pair code, task, build commit, observation and suggested change. Run a short owner review after every 2–3 pairs.

## 9. Exit and reporting
- **Report contents:**
  - a completion table for each task;
  - the friction list by severity;
  - the pretend-versus-real comprehension rate;
  - the average parent confidence;
  - the fixes made.
- **Report excludes:** any personal data. Notes are pseudonymous (pair codes can be re-identified in a small sample) and are deleted within 30 days after the report; consent forms and the code key are kept separately and destroyed at the same time.
- **Not concluded from the pilot:** a small supervised pilot does not establish product–market fit, legal compliance or safety at scale.

## 10. Open owner decisions before any session
1. Approve this plan, the consent and assent wording, and the facilitator.
2. Confirm the age range and recruitment channel.
3. Recording: none in the first pilot (decided, N3). Any future recording would need a new plan and a new consent form.
4. Confirm the exact build commit to use.
5. Market data stays manual. Licensed data is a separate gate; see `MARKET_DATA_PROVIDER_DECISION_20261127.md`.

## 11. Additions after the independent audit (F5)
- **Wording and handling:**
  - Notes are **pseudonymous**, not anonymous.
  - Consent forms and the pair-code key are stored **separately** from notes.
  - Notes are deleted **within 30 days after the report** (see `pilot/05`).
- **Prices for task 4:** facilitator-provided, clearly labelled **invented practice prices** on a printed card (`pilot/07`). The pilot build has no chart at all; the chart exists only in the normal (non-pilot) Family build.
- **Extra stop criteria** (`pilot/06`):
  - a child visibly upset by a pretend loss;
  - any external request at all, watched in the facilitator's network panel. The pilot build (`npm run build:family-pilot`) has no chart and makes none (N1);
  - any request for personal data.
- **Bias:** prefer a facilitator who is not the owner. If the owner facilitates, say so in the report.
- **Accessibility and environment:** offer accommodations (zoom, reading support). Record the browser, OS, device and the exact build commit for every session.
- **Build:** pilot only on a commit that passed the re-audit of the 71a01bf findings. Do not use 71a01bf itself.
- **Safeguarding:** a named safeguarding contact and an incident procedure (`pilot/06`) are required before any session.

## 12. Re-audit of 46443f0 (N1–N9)
- **Pilot build:** sessions use `npm run build:family-pilot`. That build contains no chart and no mention of TradingView in any file of `dist/client` or `dist/server`, in any letter case (the build fails otherwise; corrected in R2, see the evidence document). Outside sources are shown as text and cannot be opened. The pilot journeys make zero third-party requests (`e2e/family-pilot-readiness.spec.mjs`, run with `FAMILY_PILOT_BUILD=1`).
- **Recording-free (N3):** consent, assent, facilitator script and observation template all say so.
- **Incident records (N2):** kept in their own store, under a separate retention proposal for owner review (`pilot/05`, `pilot/06`). No legal compliance is claimed.
- **Prices (N4):** task 4 uses the source "Hypothetical practice price". In the pilot build it is the **only** source the selector offers, and the ledger refuses any other; its provenance is kept on the quote, every paper trade, the holding and the history.
- **Contact details:** the safeguarding contact and owner contact are kept privately by the owner, never in this repository.
- **Windows:** before the first session, follow `PILOT_CANDIDATE_REVALIDATION_PROCEDURE.md`. The pinned Windows guard is not changed.
