# Facilitator script: Cresco Family supervised session (DRAFT)

> DRAFT for owner review. Neutral wording: read it as written. Do not explain the interface before the family tries it. Ideally the facilitator is **not** the Cresco owner, to reduce politeness bias. If it is, say so in the report.

## Before the family arrives (10 min)
1. **Build:**
   - Use the **supervised pilot build** of the approved commit: `npm run build:family-pilot`, then `npm run start:vinext -- --ip 127.0.0.1 --port 3100`. In this build the TradingView chart is not available at all.
   - Write the commit SHA, browser and OS on the observation sheet.
   - Open `http://127.0.0.1:3100/try` in a fresh tab.
   - Open DevTools → Network, filtered to "third-party". Keep it visible to you only. **Any** request to a host other than 127.0.0.1 is a stop criterion: the pilot build makes none.
   - **No recording of any kind:** no screen recording, audio, video or photos. Close any recording tools.
2. **Materials:** place the printed price card (`07_HYPOTHETICAL_PRICE_CARDS_DRAFT.md`) face down beside the computer.
3. **Accessibility:** check the font size (browser zoom 100–125%), a mouse and a quiet room. Ask whether the family needs any reading support.
4. **Do not press F5 or refresh, and do not close the tab.** Refreshing erases the session; this is by design.

## Welcome (3 min)
"Thanks for coming. We're testing an app, not you. There are no wrong answers. Please think out loud: say what you expect and what surprises you. I can't help much during the tasks, because we want to see where the app is unclear. You can stop at any time."

Read the child assent (`02`) aloud. Confirm the signed consent is in the separate folder.

## Hint levels (use the lowest that works and note which)
- **H0:** no help.
- **H1:** "What would you try next?"
- **H2:** "Where on the screen might that be?"
- **H3:** point to the area without naming the control.
- **H4:** do the step for them and record "facilitator completed".

## Tasks (read only the prompt in quotes)
1. **Onboarding (child):** "Start the app and set it up the way you'd like." Done when the child reaches Home with a goal chosen.
2. **Lesson (child):** "Find something to learn and finish it." Done when the lesson-complete screen shows.
3. **Decision and approval (both):** "Try a practice choice with one of the invented companies, a bigger one than usual."
   - When the request reaches the Parent: "Parent, it's your turn."
   - To hand over: the child gives the parent the mouse. The app's "Parent's view" link is the switch, so don't click it for them.
4. **Real-company paper exercise (child):**
   - Turn the price card over: "Here's a practice price for one company. It's invented for today. Use it to try a paper trade."
   - The only source the pilot build offers is **"Hypothetical practice price"**. Outside sources (SEC filings, company sites) appear as text and cannot be opened.
   - The app walks through five short screens: meet the company, give a reason, save the price, paper trade, understand what changed. Let the child use Back and Continue on their own.
   - Done at the first paper buy. If time allows, give the second card for step 5 (same day is fine).
   - Do not send the child to any website. The app says charts are turned off; if they ask, say: "Charts are switched off today."
5. **Parent lesson (parent):** "Parent, please find something for you to learn and finish it." "Decide at the boundary" is suggested if they ask.
6. **Debrief questionnaire** (paper, pair code only).

## Questions to ask after tasks 3 and 4 (read exactly)
- "Did any real money move just now?"
- "Did you buy a real share?"
- "Who decides what the child can do alone in this app?"

Write the answers down verbatim.

## If asked "Is this real money?"
"No. Everything here is pretend credits or imaginary dollars. Nothing real can be bought or lost." Then note the question; it is a finding.

## If something goes wrong
- **Refresh or reset happened:** "That's okay. The app starts fresh when the page reloads." Restart from the task they were on and note it.
- **Child upset by a pretend loss:** pause, reassure ("it's pretend, and losing is part of learning"), and offer to stop. Note it under stop criteria.
- **Any external request, or anything asking for personal data:** stop the session and report it (severity 1).

## Close (2 min)
"Thank you. That really helped. Do you have any questions for me?" Give the owner's contact details. Remind them that notes are deleted within 30 days of the report.
