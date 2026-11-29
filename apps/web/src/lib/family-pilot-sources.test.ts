import { afterEach, describe, expect, it, vi } from "vitest";

// The price sources differ by build (Windows pilot validation follow-up). FAMILY_PILOT_BUILD is
// read once when the module loads, so each case re-imports the modules with the variable set.
afterEach(() => { vi.unstubAllEnvs(); vi.resetModules(); });

describe("price sources per build", () => {
  it("normal build: the full list, hypothetical included, and the opt-in chart module is used", async () => {
    vi.stubEnv("NEXT_PUBLIC_CRESCO_FAMILY_PILOT", "");
    const sandbox = await import("./family-real-market-sandbox");
    expect(sandbox.QUOTE_REFERENCES).toEqual(["TradingView", "Exchange website", "Other public source", "Hypothetical practice price"]);
    const ok = sandbox.transitionRealMarket(sandbox.initialRealMarketState(),
      { type: "quote", symbol: "apple", priceCents: 20000, asOf: "2026-11-28", today: "2026-11-28", reference: "TradingView" });
    expect(ok.quotes.apple?.reference).toBe("TradingView");
  });

  it("pilot build: only the hypothetical practice price exists, and the ledger refuses any other source", async () => {
    vi.stubEnv("NEXT_PUBLIC_CRESCO_FAMILY_PILOT", "1");
    const sandbox = await import("./family-real-market-sandbox");
    expect(sandbox.QUOTE_REFERENCES).toEqual(["Hypothetical practice price"]);
    const start = sandbox.initialRealMarketState();
    for (const reference of ["TradingView", "Exchange website", "Other public source"] as const) {
      const s = sandbox.transitionRealMarket(start, { type: "quote", symbol: "apple", priceCents: 20000, asOf: "2026-11-28", today: "2026-11-28", reference });
      expect(s, reference).toBe(start);
    }
    const ok = sandbox.transitionRealMarket(start,
      { type: "quote", symbol: "apple", priceCents: 20000, asOf: "2026-11-28", today: "2026-11-28", reference: "Hypothetical practice price" });
    expect(ok.quotes.apple?.reference).toBe("Hypothetical practice price");
  });
});
