/**
 * Real companies as a guided journey of five screens (founder-approved, after 9437bf0):
 * understand → reason → price → trade → outcome, one address per step.
 *
 * This module holds only the journey's own learning state (what the Child understood,
 * their reason, what they typed) and the pure rules for which step is open. It never
 * touches the paper ledger: prices, trades and holdings stay in family-real-market-sandbox,
 * with its exact accounting, intent/version checks and source rules unchanged.
 * In memory only: no storage, no network, no identity. A full page load resets it.
 */
import type { RealMarketState } from "./family-real-market-sandbox";

export const REAL_JOURNEY_COMPANIES = ["apple", "microsoft", "costco", "shopify"] as const;
export type RealJourneyCompany = typeof REAL_JOURNEY_COMPANIES[number];

export const REAL_JOURNEY_STEPS = [
  { id: "understand", n: 1, label: "Understand", title: "Meet the company" },
  { id: "reason", n: 2, label: "Your reason", title: "Why would someone choose it?" },
  { id: "price", n: 3, label: "Price", title: "Find and save a price" },
  { id: "trade", n: 4, label: "Paper trade", title: "Practice a paper trade" },
  { id: "outcome", n: 5, label: "Outcome", title: "Understand what changed" },
] as const;
export type RealJourneyStep = typeof REAL_JOURNEY_STEPS[number]["id"];
export const REAL_JOURNEY_STEP_IDS = REAL_JOURNEY_STEPS.map(s => s.id) as readonly RealJourneyStep[];

export const isJourneyCompany = (id: string): id is RealJourneyCompany => (REAL_JOURNEY_COMPANIES as readonly string[]).includes(id);
export const isJourneyStep = (id: string): id is RealJourneyStep => (REAL_JOURNEY_STEP_IDS as readonly string[]).includes(id);
export const journeyPath = (company: RealJourneyCompany, step: RealJourneyStep) => `/try/explore/real/${company}/${step}`;

/** What the Child has typed or chosen for one company. Kept across screens and companies. */
export type CompanyJourney = {
  understood: boolean;
  reason?: string;
  /** Explanation picked on the outcome screen, with the paper change it explained (so a new price asks again). */
  explained?: { index: number; right: boolean; forChangeCents: number };
  draft: { price: string; date: string | null; reference: string | null; quantity: string };
};
export type RealJourneyState = Record<RealJourneyCompany, CompanyJourney>;

const blank = (): CompanyJourney => ({ understood: false, draft: { price: "", date: null, reference: null, quantity: "0.25" } });
export function initialRealJourney(): RealJourneyState {
  return { apple: blank(), microsoft: blank(), costco: blank(), shopify: blank() };
}

export type RealJourneyAction =
  | { type: "understood"; company: RealJourneyCompany }
  | { type: "reason"; company: RealJourneyCompany; reason: string }
  | { type: "draft"; company: RealJourneyCompany; field: keyof CompanyJourney["draft"]; value: string }
  | { type: "explained"; company: RealJourneyCompany; index: number; right: boolean; forChangeCents: number }
  /** The paper portfolio was restarted: prices and trades are gone, so the outcome answer goes too. Reasons stay. */
  | { type: "paper-reset" }
  /** A new Family session: everything goes. */
  | { type: "reset" };

export function transitionRealJourney(state: RealJourneyState, action: RealJourneyAction): RealJourneyState {
  if (action.type === "reset") return initialRealJourney();
  if (action.type === "paper-reset") {
    const next = { ...state };
    for (const id of REAL_JOURNEY_COMPANIES) next[id] = { ...state[id], explained: undefined, draft: { ...state[id].draft, price: "" } };
    return next;
  }
  if (!isJourneyCompany(action.company)) return state;
  const current = state[action.company];
  switch (action.type) {
    case "understood":
      return current.understood ? state : { ...state, [action.company]: { ...current, understood: true } };
    case "reason":
      return { ...state, [action.company]: { ...current, reason: action.reason } };
    case "draft":
      if (!(action.field in current.draft) || typeof action.value !== "string" || action.value.length > 32) return state;
      return { ...state, [action.company]: { ...current, draft: { ...current.draft, [action.field]: action.value } } };
    case "explained":
      return { ...state, [action.company]: { ...current, explained: { index: action.index, right: action.right, forChangeCents: action.forChangeCents } } };
  }
}

export type StepState = { id: RealJourneyStep; n: number; label: string; title: string; unlocked: boolean; done: boolean; lockedBy?: RealJourneyStep };

/**
 * Which steps are open, from real state only. The rules mirror the safeguards:
 * no reason, no paper buy; no saved, valid price, no paper trade; nothing to explain before a trade.
 */
export function journeySteps(company: RealJourneyCompany, journey: CompanyJourney, market: RealMarketState): StepState[] {
  const quoted = Boolean(market.quotes[company]);
  const traded = market.receipts.some(r => r.symbol === company) || market.positions[company].sharesHundredths > 0;
  const hasReason = Boolean(journey.reason);
  const done: Record<RealJourneyStep, boolean> = {
    understand: journey.understood,
    reason: hasReason,
    price: quoted,
    trade: traded,
    outcome: Boolean(journey.explained?.right),
  };
  const lockedBy: Partial<Record<RealJourneyStep, RealJourneyStep>> = {};
  if (!journey.understood) lockedBy.reason = "understand";
  if (!hasReason) lockedBy.price = journey.understood ? "reason" : "understand";
  if (!hasReason || !quoted) lockedBy.trade = !journey.understood ? "understand" : !hasReason ? "reason" : "price";
  if (!traded) lockedBy.outcome = lockedBy.trade ?? "trade";
  return REAL_JOURNEY_STEPS.map(step => ({ ...step, done: done[step.id], unlocked: !lockedBy[step.id], lockedBy: lockedBy[step.id] }));
}

/**
 * Where a returning Child lands for a company: the first open step that is not done;
 * once everything has been practised, the paper trade desk (repeat trades, sells, prices).
 */
export function resumeStep(steps: StepState[]): RealJourneyStep {
  const next = steps.find(step => step.unlocked && !step.done);
  if (next) return next.id;
  return steps.find(step => step.id === "trade")?.unlocked ? "trade" : "understand";
}

export const stepIndex = (step: RealJourneyStep) => REAL_JOURNEY_STEP_IDS.indexOf(step);
export const previousStep = (step: RealJourneyStep): RealJourneyStep | null => REAL_JOURNEY_STEP_IDS[stepIndex(step) - 1] ?? null;
export const nextStep = (step: RealJourneyStep): RealJourneyStep | null => REAL_JOURNEY_STEP_IDS[stepIndex(step) + 1] ?? null;
