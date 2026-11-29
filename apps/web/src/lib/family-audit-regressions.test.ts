/**
 * Regression tests reproducing the independent audit of 71a01bf (FIX_BEFORE_PILOT).
 * Each test names the finding it pins. Pure reducers only: no network, no storage.
 */
import { describe, expect, it } from "vitest";
import {
  INITIAL_PAPER_CASH_CENTS, MAX_PRICE_CENTS, RECEIPT_LIMIT, initialRealMarketState, summarizeRealMarket, transitionRealMarket,
  type MarketCompanyId, type RealMarketAction, type RealMarketState,
} from "./family-real-market-sandbox";
import { initialFamilyPractice, remainingPeriod, transitionFamilyPractice } from "./family-public-practice";

const TODAY = "2026-11-28";
const quote = (s: RealMarketState, symbol: MarketCompanyId, priceCents: number, asOf = TODAY) =>
  transitionRealMarket(s, { type: "quote", symbol, priceCents, asOf, today: TODAY, reference: "TradingView" });
const trade = (s: RealMarketState, kind: "BUY" | "SELL", symbol: MarketCompanyId, sharesHundredths: number, expectedNextId = s.nextId) =>
  transitionRealMarket(s, { type: "trade", kind, symbol, sharesHundredths, expectedNextId });
/** cash + basis - realized is the money put in: always exactly $1,000.00, in hundredths of a cent. */
const conserved = (s: RealMarketState) =>
  s.exact.cashCC + Object.values(s.exact.basisCC).reduce((a, b) => a + b, 0) - s.exact.realizedCC;

describe("independent audit regressions", () => {
  it("F2: a second dispatch of the same trade from the same screen is refused; a deliberate repeat is allowed", () => {
    let s = quote(initialRealMarketState(), "apple", 20000);
    const seen = s.nextId;
    s = trade(s, "BUY", "apple", 25, seen);
    s = trade(s, "BUY", "apple", 25, seen); // the double-click's second event
    expect(s.positions.apple.sharesHundredths).toBe(25);
    expect(s.receipts).toHaveLength(1);
    s = trade(s, "BUY", "apple", 25, s.nextId); // a new, deliberate identical trade
    expect(s.positions.apple.sharesHundredths).toBe(50);
    expect(s.receipts).toHaveLength(2);
  });

  it("N9: every paper trade needs the ledger version it was meant for; none, stale or invalid is refused", () => {
    const s = quote(initialRealMarketState(), "apple", 20000);
    const base = { type: "trade", kind: "BUY", symbol: "apple", sharesHundredths: 25 } as const;
    expect(transitionRealMarket(s, base as unknown as RealMarketAction)).toBe(s);
    expect(transitionRealMarket(s, { ...base, expectedNextId: s.nextId + 1 })).toBe(s);
    expect(transitionRealMarket(s, { ...base, expectedNextId: Number.NaN })).toBe(s);
    expect(transitionRealMarket(s, { ...base, expectedNextId: 1.5 })).toBe(s);
    const once = transitionRealMarket(s, { ...base, expectedNextId: s.nextId });
    expect(once.positions.apple.sharesHundredths).toBe(25);
    expect(transitionRealMarket(once, { ...base, expectedNextId: s.nextId })).toBe(once); // replayed intent
  });

  it("N4: a hypothetical practice price keeps its provenance on the quote, the receipt and the holding", () => {
    let s = transitionRealMarket(initialRealMarketState(), { type: "quote", symbol: "apple", priceCents: 20000, asOf: TODAY, today: TODAY, reference: "Hypothetical practice price" });
    expect(s.quotes.apple).toMatchObject({ reference: "Hypothetical practice price", provenance: "USER_ENTERED_NOT_VERIFIED" });
    s = trade(s, "BUY", "apple", 50);
    expect(s.receipts[0]).toMatchObject({ reference: "Hypothetical practice price", provenance: "SIMULATION_NO_ORDER" });
    expect(summarizeRealMarket(s).holdings[0].quote?.reference).toBe("Hypothetical practice price");
  });

  it("F6: 200 buys of 0.01 share at $1.49 then one sell of 2.00 at $1.49 creates no gain", () => {
    let s = quote(initialRealMarketState(), "apple", 149);
    for (let i = 0; i < 200; i++) s = trade(s, "BUY", "apple", 1);
    s = trade(s, "SELL", "apple", 200);
    expect(s.exact.realizedCC).toBe(0);
    expect(s.realizedCents).toBe(0);
    expect(s.cashCents).toBe(INITIAL_PAPER_CASH_CENTS);
    // The reverse direction too: buy in bulk at $1.51, sell in 0.01 steps.
    let r = quote(initialRealMarketState(), "costco", 151);
    r = trade(r, "BUY", "costco", 200);
    for (let i = 0; i < 200; i++) r = trade(r, "SELL", "costco", 1);
    expect(r.exact.realizedCC).toBe(0);
    expect(r.cashCents).toBe(INITIAL_PAPER_CASH_CENTS);
  });

  it("F6: random sessions conserve money exactly and a round trip at a constant price never gains", () => {
    let seed = 7;
    const rand = (n: number) => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
    const ids: MarketCompanyId[] = ["apple", "microsoft", "costco", "shopify"];
    const violations: string[] = [];
    for (let session = 0; session < 3000; session++) {
      let s = initialRealMarketState();
      for (let step = 0; step < 30; step++) {
        const id = ids[rand(4)];
        const roll = rand(10);
        const action: RealMarketAction = roll < 3
          ? { type: "quote", symbol: id, priceCents: 1 + rand(60000), asOf: TODAY, today: TODAY, reference: "TradingView" }
          : { type: "trade", kind: roll < 7 ? "BUY" : "SELL", symbol: id, sharesHundredths: 1 + rand(400), expectedNextId: s.nextId };
        s = transitionRealMarket(s, action);
        // Plain checks per step, one assertion at the end: fast enough for CI runners.
        if (conserved(s) !== INITIAL_PAPER_CASH_CENTS * 100) violations.push(`${session}/${step}: not conserved`);
        if (s.exact.cashCC < 0) violations.push(`${session}/${step}: negative cash`);
        for (const k of ids) {
          if (s.positions[k].sharesHundredths === 0 && s.exact.basisCC[k] !== 0) violations.push(`${session}/${step}: basis left on ${k}`);
          if (s.exact.basisCC[k] < 0) violations.push(`${session}/${step}: negative basis on ${k}`);
        }
      }
    }
    expect(violations).toEqual([]);
    // Constant price round trips in odd sizes.
    let s = quote(initialRealMarketState(), "shopify", 23456);
    s = trade(s, "BUY", "shopify", 37); s = trade(s, "BUY", "shopify", 41);
    s = trade(s, "SELL", "shopify", 13); s = trade(s, "SELL", "shopify", 65);
    expect(s.exact.realizedCC).toBeLessThanOrEqual(0);
    expect(summarizeRealMarket(s).changeFromStartCents).toBe(0);
  }, 30_000);

  it("F9/F10: prices above $1,000,000 and dates over 30 days old are refused by the ledger itself", () => {
    const start = initialRealMarketState();
    expect(quote(start, "apple", MAX_PRICE_CENTS + 1).quotes.apple).toBeUndefined();
    expect(quote(start, "apple", MAX_PRICE_CENTS).quotes.apple?.priceCents).toBe(MAX_PRICE_CENTS);
    expect(quote(start, "apple", 10000, "1990-01-01").quotes.apple).toBeUndefined();
    expect(quote(start, "apple", 10000, "0001-01-01").quotes.apple).toBeUndefined();
    expect(quote(start, "apple", 10000, "2026-10-29").quotes.apple?.asOf).toBe("2026-10-29"); // exactly 30 days
    expect(quote(start, "apple", 10000, "2026-10-28").quotes.apple).toBeUndefined(); // 31 days
    expect(quote(start, "apple", 10000, "2026-11-29").quotes.apple).toBeUndefined(); // future
  });

  it("F15: the receipt list is capped and the UI can tell it was truncated", () => {
    let s = quote(initialRealMarketState(), "apple", 100);
    for (let i = 0; i < RECEIPT_LIMIT + 5; i++) s = trade(s, "BUY", "apple", 1);
    expect(s.receipts).toHaveLength(RECEIPT_LIMIT);
    expect(s.nextId - 1).toBe(RECEIPT_LIMIT + 5);
    expect(s.receipts[0].id).toBe(RECEIPT_LIMIT + 5); // newest first (F3 relies on this order)
  });

  it("F4: after approved exceptions exceed the period, a Parent can still tighten the Key; nothing widens", () => {
    let s = initialFamilyPractice();
    for (const amount of [40, 45]) {
      s = transitionFamilyPractice(s, { type: "buy", asset: "MKT", amount });
      const req = s.requests.find(r => r.status === "pending")!;
      s = transitionFamilyPractice(s, { type: "respond", id: req.id, choice: "approve" });
      s = transitionFamilyPractice(s, { type: "buy", asset: "MKT", amount });
    }
    expect(s.spent).toBe(85);
    const before = s;
    s = transitionFamilyPractice(s, { type: "set-key", maxPerAction: 5, maxPeriod: 60, allowed: ["ORC", "MKT", "BKT"] });
    expect(s.key).toMatchObject({ version: before.key.version + 1, maxPerAction: 5, maxPeriod: 60 });
    expect(s.spent).toBe(85); // history preserved
    expect(remainingPeriod(s)).toBe(0); // no autonomous spending left
    expect(s.feedback).toMatch(/85 credits were already used this period/);
    // Inside the new per-choice limit, the child still cannot act alone: the period is used up.
    const asked = transitionFamilyPractice(s, { type: "buy", asset: "ORC", amount: 5 });
    expect(asked.spent).toBe(85);
    expect(asked.requests.find(r => r.asset === "ORC" && r.amount === 5)?.status).toBe("pending");
    // Invalid Keys are still refused.
    expect(transitionFamilyPractice(s, { type: "set-key", maxPerAction: 0, maxPeriod: 60, allowed: ["ORC"] }).key.version).toBe(s.key.version);
    expect(transitionFamilyPractice(s, { type: "set-key", maxPerAction: 30, maxPeriod: 20, allowed: ["ORC"] }).key.version).toBe(s.key.version);
  });
});
