/**
 * Interactive Parent lessons (issue #136). Seven adult-oriented lessons, each
 * with one objective, two activities chosen for the concept (opening a
 * conversation, sorting what changes what, evaluating an approval request,
 * planning a practice Key, reasoning about risk and safety) and the lesson's
 * existing vetted check question with a hint for every wrong answer.
 *
 * Practice only. These activities are exercises about decisions, never the
 * decisions themselves: completing them can only add the lesson to the
 * Parent's own progress. They never change My Key, a pending request, either
 * ledger or the Child's progress. All amounts are invented examples.
 */
import type { InteractiveLesson } from "./family-lesson-interactions";

const PRACTICE_NOTE = "Practice only: nothing in this lesson changes your Key, a request or your child's progress.";
const L = (lesson: InteractiveLesson): InteractiveLesson => ({ ...lesson, intro: `${lesson.intro} ${PRACTICE_NOTE}` });

export const PARENT_LESSON_CATALOGUE: Record<string, InteractiveLesson> = {
  "p-basics": L({
    id: "p-basics", objective: "Open a money conversation with questions about goals, and tell needs, wants and goals apart together.",
    intro: "Try an opening line with your child, then sort a week of spending with them.",
    beats: [
      { kind: "decide", id: "basics-open", title: "The first conversation",
        situation: "Your child says: \"I want to save for a new bike.\" You have a few minutes before dinner.",
        question: "How do you open the conversation?",
        options: [
          { id: "ask", label: "\"What makes it important to you, and when would you like it?\"", tone: "good",
            consequence: "Your child explains the goal in their own words. You learn the time horizon, which shapes every later choice.",
            numbers: [{ label: "Who talks most", value: "Your child" }, { label: "What you learn", value: "Goal and timing" }] },
          { id: "redirect", label: "\"A bike is expensive. Here is what you should buy instead.\"", tone: "careful",
            consequence: "The decision moves to you. Your child may stop sharing goals, and there is nothing left to practise.",
            numbers: [{ label: "Who talks most", value: "You" }, { label: "What you learn", value: "Very little" }] },
          { id: "grow", label: "\"Let's put it into shares so it grows faster.\"", tone: "risky",
            consequence: "A goal a few months away is exposed to prices that can fall. Money needed soon is usually kept safe, not risked.",
            numbers: [{ label: "Time horizon", value: "A few months" }, { label: "If prices fall 25%", value: "60 becomes 45" }] },
        ],
        insight: "Questions about the goal and its timing come before any talk of where money goes." },
      { kind: "sort", id: "basics-sort", title: "Needs, wants and goals",
        prompt: "Sort a week of your child's spending with them. Tap a group for each item.",
        buckets: [{ id: "need", label: "Need" }, { id: "want", label: "Want" }, { id: "goal", label: "Goal (later)" }],
        items: [
          { id: "bus", label: "Bus pass for school", bucket: "need", why: "Getting to school is a need." },
          { id: "skin", label: "A new game skin", bucket: "want", why: "Nice to have, not necessary." },
          { id: "bike", label: "A bike in four months", bucket: "goal", why: "Something planned for later, with a date." },
          { id: "lunch", label: "Lunch money", bucket: "need", why: "Food is a need." },
          { id: "concert", label: "A concert ticket next year", bucket: "goal", why: "A later goal worth saving for." },
        ] },
      { kind: "check", id: "basics-check", hints: ["Nobody can promise returns, and a promise like that teaches the wrong lesson.", "", "A wallet or account is not needed to talk about goals; the conversation comes first."] },
    ],
  }),

  "p-key": L({
    id: "p-key", objective: "Predict which practice choices your child can make alone under a Key, and plan a Key on paper.",
    intro: "Work out what a Key allows, then sketch a sensible plan for a month. Your real Key stays as it is.",
    beats: [
      { kind: "sort", id: "key-sort", title: "Alone, or to the Parent?",
        prompt: "Example Key: up to 15 credits a choice, 60 a period, for three practice companies. Sort each choice.",
        buckets: [{ id: "alone", label: "Child decides alone" }, { id: "parent", label: "Goes to the Parent" }],
        items: [
          { id: "ten", label: "10 credits in a listed company", bucket: "alone", why: "Inside the per-choice limit and the period limit." },
          { id: "fifteen", label: "Exactly 15 credits in a listed company", bucket: "alone", why: "The limit includes 15 itself." },
          { id: "twentyfive", label: "25 credits in one choice", bucket: "parent", why: "Above 15 a choice, so it waits for you." },
          { id: "period", label: "12 credits when only 8 are left this period", bucket: "parent", why: "The period limit would be exceeded." },
          { id: "unlisted", label: "5 credits in a company not on the Key", bucket: "parent", why: "Only listed companies are inside the Key." },
        ] },
      { kind: "allocate", id: "key-plan", title: "Sketch a month on paper",
        prompt: "Plan 60 practice credits for a month with your child. Protect at least 30 for the goal, keep small choices to 20 or less, and leave at least 10 for things you would rather discuss first.",
        total: 60, step: 5,
        buckets: [
          { id: "goal", label: "Saved for the goal", min: 30, start: 20 },
          { id: "small", label: "Small choices alone", max: 20, start: 30 },
          { id: "ask", label: "Discuss first", min: 10, start: 0 },
        ],
        success: "A plan that protects the goal and keeps small choices small. Changing the real Key is a separate, explicit step in My Key." },
      { kind: "check", id: "key-check", hints: ["The point of a Key is that small choices inside it need no new approval.", "", "Badges never change permissions; only the Key does."] },
    ],
  }),

  "p-risk": L({
    id: "p-risk", objective: "Explain why spreading money out reduces, but never removes, risk, and tell savings from investments.",
    intro: "Look at a tempting choice with invented numbers, then sort where money can sit.",
    beats: [
      { kind: "decide", id: "risk-one", title: "All in one company?",
        situation: "Your child has 40 practice credits. One invented company rose four weeks in a row and they want to put everything in it.",
        chart: { label: "Invented example: four weeks of rises, then an uncertain fifth", points: [10, 12, 13, 15, 16] },
        question: "What do you suggest?",
        options: [
          { id: "all", label: "Put all 40 in that company", tone: "risky",
            consequence: "If it falls 30%, 40 becomes 28: a 12-credit loss with nothing else to soften it.",
            numbers: [{ label: "If it falls 30%", value: "40 → 28" }, { label: "Loss", value: "12 credits" }] },
          { id: "spread", label: "Spread 40 across three different companies", tone: "careful",
            consequence: "If one falls 30% and the others hold, about 13 of 40 is hit: a loss of about 4. Spreading softens a fall but cannot prevent one.",
            numbers: [{ label: "One falls 30%", value: "about −4" }, { label: "All fall 30%", value: "still −12" }] },
          { id: "goal", label: "Keep the goal money saved, practise with a small part", tone: "good",
            consequence: "The goal is protected, and a small amount (say 10) teaches how prices move. The worst case is small.",
            numbers: [{ label: "At risk", value: "10 credits" }, { label: "If it falls 30%", value: "−3" }] },
        ],
        insight: "Past rises do not predict the next week. Diversification reduces concentration; it never guarantees against losses." },
      { kind: "sort", id: "risk-sort", title: "Where can money sit?",
        prompt: "Sort each place by what it is.",
        buckets: [{ id: "save", label: "Savings" }, { id: "invest", label: "Investment" }, { id: "token", label: "A token representing an asset" }],
        items: [
          { id: "account", label: "A savings account at a bank", bucket: "save", why: "Kept for later, not exposed to share prices." },
          { id: "jar", label: "Coins in a jar at home", bucket: "save", why: "Simple savings, though it earns nothing." },
          { id: "share", label: "A share of a company", bucket: "invest", why: "Its value goes up and down with the company and the market." },
          { id: "fund", label: "A fund holding many companies", bucket: "invest", why: "Spread out, but still an investment that can fall." },
          { id: "tokenised", label: "A digital token said to represent a share", bucket: "token", why: "A representation: check who issues it and what rights it really gives." },
        ] },
      { kind: "check", id: "risk-check", hints: ["Spreading out reduces concentration but cannot remove risk.", "The prices here are invented, never live data.", ""] },
    ],
  }),

  "p-boundary": L({
    id: "p-boundary", objective: "Evaluate a request above the Key and tell approve once, decline and changing the Key apart.",
    intro: "Read an example request the way you would read a real one in this app, then match each action to what it changes.",
    beats: [
      { kind: "decide", id: "boundary-request", title: "An example request",
        situation: "Example request (not a real one): 25 credits for Neighborhood Markets. Reason given: \"It fits what I am saving for.\" Your Key allows 15 a choice. Your child met Mina and answered her dilemma first.",
        question: "What would you do with this exact request?",
        options: [
          { id: "once", label: "Approve once", tone: "good",
            consequence: "Only this exact 25-credit choice can happen, one time. The Key stays at 15 for everything else.",
            numbers: [{ label: "Changes", value: "This request only" }, { label: "Key afterwards", value: "Still 15" }] },
          { id: "decline", label: "Decline, with a reason", tone: "good",
            consequence: "Nothing is bought. Your reason (for example \"Let's talk about it first\") becomes the conversation.",
            numbers: [{ label: "Changes", value: "Nothing bought" }, { label: "Key afterwards", value: "Still 15" }] },
          { id: "raise", label: "Raise the Key to 30 so it goes through", tone: "careful",
            consequence: "Every future choice up to 30 is now allowed without asking, and pending requests expire. That is a bigger decision than this one request.",
            numbers: [{ label: "Changes", value: "All future choices" }, { label: "Pending requests", value: "Expire" }] },
        ],
        insight: "Approve once and decline answer one request. Changing the Key changes everything after it, so do it on purpose." },
      { kind: "sort", id: "boundary-sort", title: "What changes what?",
        prompt: "Match each action to what it really changes.",
        buckets: [{ id: "one", label: "This one request" }, { id: "future", label: "All future choices" }, { id: "none", label: "Nothing about permission" }],
        items: [
          { id: "approve", label: "Approve once", bucket: "one", why: "One exact action, one time." },
          { id: "decline", label: "Decline", bucket: "one", why: "This request is closed; nothing is bought." },
          { id: "edit", label: "Edit the Key", bucket: "future", why: "The new limits apply from now on, and older requests expire." },
          { id: "quiz", label: "Your child finishes a lesson", bucket: "none", why: "Learning never widens permissions." },
          { id: "badge", label: "A badge is earned", bucket: "none", why: "Badges are encouragement, not permission." },
        ] },
      { kind: "check", id: "boundary-check", hints: ["", "That would be editing the Key, a separate and explicit step.", "Learning progress is never touched by an approval."] },
    ],
  }),

  "p-together": L({
    id: "p-together", objective: "Review a disappointing outcome with your child and keep any change to the Key an explicit adult decision.",
    intro: "Respond to a practice loss, then decide what can and cannot widen a Key.",
    beats: [
      { kind: "decide", id: "together-loss", title: "After a practice loss",
        situation: "Your child's practice holding fell 20%: 15 credits became 12. They look disappointed.",
        question: "What do you say first?",
        options: [
          { id: "reflect", label: "\"What did you notice, and what would you do differently?\"", tone: "good",
            consequence: "Your child connects the fall to what they knew, and a small loss becomes a lesson. The Key does not need to change.",
            numbers: [{ label: "Loss", value: "3 credits (invented)" }, { label: "Learning", value: "Their own words" }] },
          { id: "remove", label: "\"That's it, no more practice choices.\"", tone: "careful",
            consequence: "It protects credits, but the chance to learn from a small, safe loss is gone.",
            numbers: [{ label: "Loss", value: "3 credits" }, { label: "Learning", value: "Stopped" }] },
          { id: "double", label: "\"Buy more now to win it back.\"", tone: "risky",
            consequence: "Chasing a loss increases what is at risk. Buying 15 more and then falling another 20% turns a 3-credit loss into about 8.",
            numbers: [{ label: "Paid in total", value: "30 credits" }, { label: "After −20%", value: "≈ 21.6 (loss ≈ 8)" }] },
        ],
        insight: "Review choices and outcomes together. Autonomy grows through conversation, not through a reaction to one result." },
      { kind: "sort", id: "together-sort", title: "What may widen a Key?",
        prompt: "Sort each event.",
        buckets: [{ id: "explicit", label: "Can widen it, as an explicit Parent action" }, { id: "never", label: "Never widens it by itself" }],
        items: [
          { id: "talk", label: "You decide in My Key after talking together", bucket: "explicit", why: "An authorized parent, on purpose, through an explicit action." },
          { id: "quiz", label: "A quiz is passed", bucket: "never", why: "Learning is not permission." },
          { id: "badge", label: "A badge is earned", bucket: "never", why: "Encouragement, not authority." },
          { id: "suggest", label: "An app suggestion", bucket: "never", why: "Recommendations must never change limits automatically." },
          { id: "insist", label: "Your child insists", bucket: "never", why: "Their view matters, but the change is still your explicit decision." },
        ] },
      { kind: "check", id: "together-check", hints: ["A quiz shows learning, not permission.", "Algorithms and badges must never change limits.", ""] },
    ],
  }),

  "p-digital": L({
    id: "p-digital", objective: "Recognise pressure tactics and keep private information private, then turn a suspicious message into a teaching moment.",
    intro: "Decide what is safe to share, then respond to an urgent message.",
    beats: [
      { kind: "sort", id: "digital-sort", title: "Safe to share?",
        prompt: "Your child is chatting with an online \"investing club\". Sort what they may share.",
        buckets: [{ id: "never", label: "Never share" }, { id: "fine", label: "Fine to discuss" }],
        items: [
          { id: "phrase", label: "A wallet recovery phrase", bucket: "never", why: "It gives full access to an account." },
          { id: "code", label: "A one-time code from a text message", bucket: "never", why: "Codes are how accounts are taken over." },
          { id: "id", label: "A photo of an ID card", bucket: "never", why: "Identity documents can be misused." },
          { id: "company", label: "Which company they find interesting", bucket: "fine", why: "An opinion, not a secret." },
          { id: "fees", label: "A question about how fees work", bucket: "fine", why: "Good questions are safe to ask." },
        ] },
      { kind: "decide", id: "digital-message", title: "An urgent message",
        situation: "A message signed \"Cresco Support\" says: \"Your account will be locked in 10 minutes. Reply with the code we just sent.\" This app has no accounts and never asks for codes.",
        question: "What do you and your child do?",
        options: [
          { id: "verify", label: "Stop, do not reply, and talk through the warning signs", tone: "good",
            consequence: "Nothing is shared. Urgency, a request for a code and a too-official signature are the lesson.",
            numbers: [{ label: "Shared", value: "Nothing" }, { label: "Warning signs", value: "3" }] },
          { id: "reply", label: "Reply with the code to avoid the lock", tone: "risky",
            consequence: "Anyone holding the code can take over the account it protects.",
            numbers: [{ label: "Shared", value: "Access code" }, { label: "Warning signs missed", value: "3" }] },
          { id: "ignore", label: "Delete it and say nothing", tone: "careful",
            consequence: "Safe this time, but the next message may come when you are not there.",
            numbers: [{ label: "Shared", value: "Nothing" }, { label: "Learning", value: "None" }] },
        ],
        insight: "Pressure, secrecy and guarantees are warning signs. Safety comes before any opportunity." },
      { kind: "check", id: "digital-check", hints: ["Never share access credentials to verify anything.", "", "Never send a child's photo or identity to an unverified service."] },
    ],
  }),

  "p-research": L({
    id: "p-research", objective: "Guide company research with open questions, separate facts from guesses, and keep research apart from permission.",
    intro: "Answer a direct question about a share, then sort facts from guesses.",
    beats: [
      { kind: "decide", id: "research-ask", title: "\"Will it go up?\"",
        situation: "Your child asks: \"Will Apple's shares go up? Everyone has an iPhone.\"",
        question: "How do you answer?",
        options: [
          { id: "questions", label: "\"Nobody knows. How does it make money, and what could go wrong?\"", tone: "good",
            consequence: "Your child starts researching the business, with official sources, instead of guessing a price.",
            numbers: [{ label: "Next step", value: "Read the annual report" }, { label: "Prediction", value: "None" }] },
          { id: "yes", label: "\"Yes, it's a big brand, it will.\"", tone: "risky",
            consequence: "A familiar brand is not evidence about a future price, and it sounds like a tip.",
            numbers: [{ label: "Evidence", value: "None" }, { label: "Sounds like", value: "Advice" }] },
          { id: "avoid", label: "\"We don't talk about shares.\"", tone: "careful",
            consequence: "Safe, but the curiosity goes elsewhere, often to sources that do give tips.",
            numbers: [{ label: "Learning", value: "Stopped" }, { label: "Where it goes", value: "Elsewhere" }] },
        ],
        insight: "Ask open questions, look at the evidence, and remember that research is never permission to buy." },
      { kind: "sort", id: "research-sort", title: "Fact or guess?",
        prompt: "Sort each statement your child found.",
        buckets: [{ id: "fact", label: "A fact you can check" }, { id: "guess", label: "A guess or opinion" }],
        items: [
          { id: "revenue", label: "Revenue in the latest annual report", bucket: "fact", why: "Published in an official, dated filing." },
          { id: "date", label: "The date that report was filed", bucket: "fact", why: "On the filing itself." },
          { id: "double", label: "\"The price will double next year\"", bucket: "guess", why: "A prediction nobody can check today." },
          { id: "video", label: "A video calling it \"the next big thing\"", bucket: "guess", why: "An opinion, often without sources." },
          { id: "customers", label: "What the company sells and to whom", bucket: "fact", why: "Described in its own filings and website." },
        ] },
      { kind: "check", id: "research-check", hints: ["Nobody can know that, and it turns research into speculation.", "", "The Key is never skipped; research and permission stay separate."] },
    ],
  }),
};

export const PARENT_INTERACTIVE_LESSON_IDS = Object.keys(PARENT_LESSON_CATALOGUE) as readonly string[];

/** The interactive version of a Parent lesson, or null. Separate from the Child path on purpose. */
export function parentInteractiveLessonFor(id: string): InteractiveLesson | null {
  return PARENT_LESSON_CATALOGUE[id] ?? null;
}
