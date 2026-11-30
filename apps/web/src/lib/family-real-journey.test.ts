/** The guided Real companies journey: gates, resume point, kept drafts and routes. Pure functions only. */
import { describe, expect, it } from "vitest";
import {
  REAL_JOURNEY_COMPANIES, REAL_JOURNEY_STEP_IDS, initialRealJourney, journeyPath, journeySteps, nextStep, previousStep, resumeStep,
  transitionRealJourney, type RealJourneyState,
} from "./family-real-journey";
import { initialRealMarketState, transitionRealMarket, type RealMarketState } from "./family-real-market-sandbox";
import { familyStoryRouteAllowed, realJourneyPath, shellModeOfPath, tabOfPath } from "./family-story-routes";

const TODAY = "2026-11-30";
const quote = (m: RealMarketState, priceCents = 20000) =>
  transitionRealMarket(m, { type: "quote", symbol: "apple", priceCents, asOf: TODAY, today: TODAY, reference: "Hypothetical practice price" });
const buy = (m: RealMarketState, shares = 25) => transitionRealMarket(m, { type: "trade", kind: "BUY", symbol: "apple", sharesHundredths: shares, expectedNextId: m.nextId });
const open = (j: RealJourneyState, m: RealMarketState) => Object.fromEntries(journeySteps("apple", j.apple, m).map(s => [s.id, s.unlocked]));
const done = (j: RealJourneyState, m: RealMarketState) => Object.fromEntries(journeySteps("apple", j.apple, m).map(s => [s.id, s.done]));

describe("Real companies journey", () => {
  it("opens one step at a time: understand → reason → price → trade → outcome", () => {
    let j = initialRealJourney();
    let m = initialRealMarketState();
    expect(open(j, m)).toEqual({ understand: true, reason: false, price: false, trade: false, outcome: false });
    expect(resumeStep(journeySteps("apple", j.apple, m))).toBe("understand");
    j = transitionRealJourney(j, { type: "understood", company: "apple" });
    expect(open(j, m)).toMatchObject({ reason: true, price: false });
    j = transitionRealJourney(j, { type: "reason", company: "apple", reason: "use-products" });
    expect(open(j, m)).toMatchObject({ price: true, trade: false });
    m = quote(m);
    expect(open(j, m)).toMatchObject({ trade: true, outcome: false });
    expect(resumeStep(journeySteps("apple", j.apple, m))).toBe("trade");
    m = buy(m);
    expect(open(j, m)).toMatchObject({ outcome: true });
    expect(resumeStep(journeySteps("apple", j.apple, m))).toBe("outcome");
    j = transitionRealJourney(j, { type: "explained", company: "apple", index: 1, right: true, forChangeCents: 500 });
    expect(done(j, m)).toEqual({ understand: true, reason: true, price: true, trade: true, outcome: true });
    // Everything practised: a returning Child lands on the paper trade desk, not on step 1 again.
    expect(resumeStep(journeySteps("apple", j.apple, m))).toBe("trade");
  });

  it("a direct trade screen still needs both the reason and a saved, valid price", () => {
    let j = transitionRealJourney(initialRealJourney(), { type: "understood", company: "apple" });
    const priced = quote(initialRealMarketState());
    // A price without a reason: trade stays locked, behind the reason.
    expect(journeySteps("apple", j.apple, priced).find(s => s.id === "trade")).toMatchObject({ unlocked: false, lockedBy: "reason" });
    j = transitionRealJourney(j, { type: "reason", company: "apple", reason: "big-revenue" });
    // A reason without a price: trade stays locked, behind the price.
    expect(journeySteps("apple", j.apple, initialRealMarketState()).find(s => s.id === "trade")).toMatchObject({ unlocked: false, lockedBy: "price" });
    // The ledger itself refuses an invalid price, so no quote means no trade.
    const refused = transitionRealMarket(initialRealMarketState(), { type: "quote", symbol: "apple", priceCents: 0, asOf: TODAY, today: TODAY, reference: "Hypothetical practice price" });
    expect(journeySteps("apple", j.apple, refused).find(s => s.id === "trade")?.unlocked).toBe(false);
  });

  it("keeps each company's reason, typed price and quantity apart and across navigation", () => {
    let j = initialRealJourney();
    j = transitionRealJourney(j, { type: "reason", company: "costco", reason: "members" });
    j = transitionRealJourney(j, { type: "draft", company: "costco", field: "price", value: "101.50" });
    j = transitionRealJourney(j, { type: "draft", company: "costco", field: "quantity", value: "1.25" });
    j = transitionRealJourney(j, { type: "draft", company: "apple", field: "quantity", value: "0.50" });
    expect(j.costco).toMatchObject({ reason: "members", draft: { price: "101.50", quantity: "1.25" } });
    expect(j.apple.reason).toBeUndefined();
    expect(j.apple.draft).toMatchObject({ price: "", quantity: "0.50" });
    // Oversized or unknown input is ignored, not stored.
    expect(transitionRealJourney(j, { type: "draft", company: "apple", field: "price", value: "9".repeat(40) })).toBe(j);
    expect(transitionRealJourney(j, { type: "reason", company: "nope" as never, reason: "x" })).toBe(j);
  });

  it("restarting the paper portfolio keeps reasons and understanding; a new Family session clears everything", () => {
    let j = transitionRealJourney(initialRealJourney(), { type: "understood", company: "apple" });
    j = transitionRealJourney(j, { type: "reason", company: "apple", reason: "use-products" });
    j = transitionRealJourney(j, { type: "explained", company: "apple", index: 1, right: true, forChangeCents: 100 });
    j = transitionRealJourney(j, { type: "draft", company: "apple", field: "price", value: "210.00" });
    const paper = transitionRealJourney(j, { type: "paper-reset" });
    expect(paper.apple).toMatchObject({ understood: true, reason: "use-products", explained: undefined, draft: { price: "" } });
    expect(transitionRealJourney(j, { type: "reset" })).toEqual(initialRealJourney());
  });

  it("the outcome needs a fresh explanation for each new change", () => {
    let j = initialRealJourney();
    j = transitionRealJourney(j, { type: "explained", company: "apple", index: 0, right: false, forChangeCents: 500 });
    expect(done(j, initialRealMarketState()).outcome).toBe(false);
  });

  it("has one address per step for each company, framed like a lesson, under Explore", () => {
    expect(REAL_JOURNEY_STEP_IDS).toEqual(["understand", "reason", "price", "trade", "outcome"]);
    expect(previousStep("understand")).toBeNull();
    expect(nextStep("trade")).toBe("outcome");
    for (const company of REAL_JOURNEY_COMPANIES) for (const step of REAL_JOURNEY_STEP_IDS) {
      const path = journeyPath(company, step);
      expect(familyStoryRouteAllowed(path)).toBe(true);
      expect(realJourneyPath(path)).toEqual({ company, step });
      expect(shellModeOfPath(path)).toBe("focus");
      expect(tabOfPath(path)).toBe("explore");
    }
    for (const bad of ["/try/explore/real/apple", "/try/explore/real/apple/", "/try/explore/real/tesla/price", "/try/explore/real/apple/buy",
      "/try/explore/real/Apple/price", "/try/explore/real/apple/price/x"]) {
      expect(familyStoryRouteAllowed(bad), bad).toBe(false);
    }
    expect(shellModeOfPath("/try/explore/real")).toBe("child");
  });
});
