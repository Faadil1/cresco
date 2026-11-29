/**
 * R5: an independent check of average-cost accounting on partial sales.
 *
 * The expected values do NOT come from the ledger. They come from a separate
 * model written here with exact rationals (BigInt numerator / denominator), in
 * whole cents and shares, plus hand-computed cases. The same checker is then run
 * against a deliberately wrong "whole-cent" ledger (cost basis kept and rounded
 * to the cent) to show that these tests catch that mistake.
 * Pure functions only: no network, no storage.
 */
import { describe, expect, it } from "vitest";
import { initialRealMarketState, transitionRealMarket, type MarketCompanyId, type RealMarketState } from "./family-real-market-sandbox";

const TODAY = "2026-11-28";
type Op = { kind: "BUY" | "SELL"; priceCents: number; sharesHundredths: number };
/** What any ledger under test must report after each step, in hundredths of a cent (cc). */
type Observed = { realizedCC: number; basisCC: number; cashCC: number; sharesHundredths: number };
type Ledger = (ops: Op[]) => Observed[];

// ---------- exact rational model (independent of the ledger) ----------
type Q = { n: bigint; d: bigint };
const B = (x: number) => BigInt(x); // no BigInt literals: the tsconfig target predates them
const gcd = (a: bigint, b: bigint): bigint => (b === B(0) ? (a < B(0) ? -a : a) : gcd(b, a % b));
const q = (n: bigint, d = B(1)): Q => { const g = gcd(n, d) || B(1); const s = d < B(0) ? -B(1) : B(1); return { n: (s * n) / g, d: (s * d) / g }; };
const add = (a: Q, b: Q) => q(a.n * b.d + b.n * a.d, a.d * b.d);
const sub = (a: Q, b: Q) => q(a.n * b.d - b.n * a.d, a.d * b.d);
const mul = (a: Q, b: Q) => q(a.n * b.n, a.d * b.d);
const div = (a: Q, b: Q) => q(a.n * b.d, a.d * b.n);
/** Value in cc of an exact rational number of cents. */
const toCCExact = (cents: Q) => mul(cents, q(B(100)));
const isInt = (x: Q) => x.d === B(1);

/** Average cost: a sale removes basis × (shares sold / shares held), with no rounding at all. */
function exactModel(ops: Op[]) {
  let shares = q(B(0)), basis = q(B(0)), realized = q(B(0)), cash = q(B(100_000)); // cents, shares
  return ops.map(op => {
    const qty = q(BigInt(op.sharesHundredths), B(100));
    const value = mul(q(BigInt(op.priceCents)), qty); // cents, exact
    if (op.kind === "BUY") { shares = add(shares, qty); basis = add(basis, value); cash = sub(cash, value); }
    else {
      const soldBasis = mul(basis, div(qty, shares));
      realized = add(realized, sub(value, soldBasis));
      basis = sub(basis, soldBasis); shares = sub(shares, qty); cash = add(cash, value);
    }
    return { shares, basisCC: toCCExact(basis), realizedCC: toCCExact(realized), cashCC: toCCExact(cash) };
  });
}

// ---------- ledgers under test ----------
const realLedger: Ledger = ops => {
  let s: RealMarketState = initialRealMarketState();
  const id: MarketCompanyId = "apple";
  return ops.map(op => {
    s = transitionRealMarket(s, { type: "quote", symbol: id, priceCents: op.priceCents, asOf: TODAY, today: TODAY, reference: "Hypothetical practice price" });
    const before = s.nextId;
    s = transitionRealMarket(s, { type: "trade", kind: op.kind, symbol: id, sharesHundredths: op.sharesHundredths, expectedNextId: s.nextId });
    if (s.nextId === before) throw new Error("trade refused: " + JSON.stringify(op));
    return { realizedCC: s.exact.realizedCC, basisCC: s.exact.basisCC[id], cashCC: s.exact.cashCC, sharesHundredths: s.positions[id].sharesHundredths };
  });
};

/** The mistake R5 must catch: amounts and cost basis kept in whole cents, rounded at every step. */
const wholeCentMutant: Ledger = ops => {
  let shares = 0, basisC = 0, realizedC = 0, cashC = 100_000;
  return ops.map(op => {
    const valueC = Math.round((op.priceCents * op.sharesHundredths) / 100);
    if (op.kind === "BUY") { shares += op.sharesHundredths; basisC += valueC; cashC -= valueC; }
    else {
      const soldC = op.sharesHundredths === shares ? basisC : Math.round((basisC * op.sharesHundredths) / shares);
      realizedC += valueC - soldC; basisC -= soldC; shares -= op.sharesHundredths; cashC += valueC;
    }
    return { realizedCC: realizedC * 100, basisCC: basisC * 100, cashCC: cashC * 100, sharesHundredths: shares };
  });
};

// ---------- the checker ----------
/**
 * Every step, compared with the exact model:
 * - cash is exact (trade values are whole cc, so nothing may be rounded);
 * - basis and realized are within the ledger's documented precision: one sale's
 *   rounding to 1/100 of a cent, at most half a cc each, accumulated over sales;
 * - when the exact value is a whole number of cc, it must match exactly;
 * - after a full sale, realized equals the exact model exactly, and no basis remains.
 */
function check(ledger: Ledger, ops: Op[]): string[] {
  const got = ledger(ops), want = exactModel(ops);
  const problems: string[] = [];
  let sales = 0;
  got.forEach((g, i) => {
    const w = want[i];
    if (ops[i].kind === "SELL") sales++;
    const tolerance = q(BigInt(sales), B(2)); // sales × 0.5 cc
    const within = (actual: number, exact: Q) => {
      const diff = sub(q(BigInt(actual)), exact);
      const abs = diff.n < B(0) ? q(-diff.n, diff.d) : diff;
      return abs.n * tolerance.d <= tolerance.n * abs.d;
    };
    if (!isInt(w.cashCC) || BigInt(g.cashCC) !== w.cashCC.n) problems.push(`step ${i}: cash ${g.cashCC} ≠ ${w.cashCC.n}/${w.cashCC.d}`);
    for (const k of ["basisCC", "realizedCC"] as const) {
      const exact = w[k];
      if (isInt(exact) && sales <= 1 && BigInt(g[k]) !== exact.n) problems.push(`step ${i}: ${k} ${g[k]} ≠ exact ${exact.n}`);
      else if (!within(g[k], exact)) problems.push(`step ${i}: ${k} ${g[k]} too far from ${exact.n}/${exact.d}`);
    }
    if (w.shares.n === B(0)) {
      if (g.basisCC !== 0) problems.push(`step ${i}: basis ${g.basisCC} left with no shares`);
      if (!isInt(w.realizedCC) || BigInt(g.realizedCC) !== w.realizedCC.n) problems.push(`step ${i}: closed position realized ${g.realizedCC} ≠ exact ${w.realizedCC.n}/${w.realizedCC.d}`);
    }
  });
  return problems;
}

const buy = (priceCents: number, sharesHundredths: number): Op => ({ kind: "BUY", priceCents, sharesHundredths });
const sell = (priceCents: number, sharesHundredths: number): Op => ({ kind: "SELL", priceCents, sharesHundredths });

describe("R5: exact average cost on partial sales (independent model)", () => {
  it("hand-computed: three buys of 0.01 at $1.49, then a partial sale of 0.02 at $1.49", () => {
    // By hand: each buy costs 1.49 cents = 149 cc; basis 447 cc for 0.03 shares.
    // Selling 0.02 removes 447 × 2/3 = 298 cc of basis; proceeds are 2.98 cents = 298 cc.
    // So realized = 0 and the remaining 0.01 share carries 149 cc.
    const ops = [buy(149, 1), buy(149, 1), buy(149, 1), sell(149, 2)];
    const last = realLedger(ops).at(-1)!;
    expect(last).toEqual({ realizedCC: 0, basisCC: 149, cashCC: 10_000_000 - 149, sharesHundredths: 1 });
    expect(check(realLedger, ops)).toEqual([]);
    // The whole-cent mistake: 1.49¢ → 1¢ per buy (basis 3¢), proceeds 2.98¢ → 3¢,
    // sold basis round(3 × 2/3) = 2¢, so it reports a phantom +1¢ gain.
    expect(wholeCentMutant(ops).at(-1)!.realizedCC).toBe(100);
    expect(check(wholeCentMutant, ops).length).toBeGreaterThan(0);
  });

  it("hand-computed: average cost across two prices, a partial sale at a third", () => {
    // Buy 1.00 at $10.00 (1,000¢) and 3.00 at $14.00 (4,200¢): 4.00 shares, basis 5,200¢, average $13.00.
    // Sell 1.50 at $16.00: proceeds 2,400¢; basis removed 5,200 × 1.5/4 = 1,950¢; realized +450¢.
    // Remaining 2.50 shares carry 3,250¢ (still $13.00 each). Then sell the rest at $12.00:
    // proceeds 3,000¢, realized −250¢, total +200¢ = (2,400 + 3,000) − 5,200.
    const ops = [buy(1000, 100), buy(1400, 300), sell(1600, 150), sell(1200, 250)];
    const got = realLedger(ops);
    expect(got[2]).toMatchObject({ realizedCC: 45_000, basisCC: 325_000, sharesHundredths: 250 });
    expect(got[3]).toMatchObject({ realizedCC: 20_000, basisCC: 0, sharesHundredths: 0, cashCC: 10_000_000 + 20_000 });
    expect(check(realLedger, ops)).toEqual([]);
  });

  it("hand-computed: a basis that does not divide evenly is kept to 1/100 of a cent, not to the cent", () => {
    // Buy 0.03 at $3.33: 9.99¢ = 999 cc. Sell 0.01 at $3.33: exact basis removed 333 cc, realized 0.
    // Buy 0.01 at $1.00 (100 cc): basis 666 + 100 = 766 cc for 0.03. Sell 0.02 at $2.00 (400 cc):
    // exact basis removed 766 × 2/3 = 510.67 cc → the ledger removes 511 cc, realized −111 cc (exact −110.67).
    // Sell the last 0.01 at $2.00 (200 cc): basis 255 cc removed, realized 200 − 255 = −55, total −166 cc,
    // which is exactly (333 + 400 + 200) − (999 + 100) = −166 cc.
    const ops = [buy(333, 3), sell(333, 1), buy(100, 1), sell(200, 2), sell(200, 1)];
    const got = realLedger(ops);
    expect(got[1].realizedCC).toBe(0);
    expect(got[3]).toMatchObject({ realizedCC: -111, basisCC: 255 });
    expect(got[4]).toMatchObject({ realizedCC: -166, basisCC: 0, sharesHundredths: 0 });
    expect(check(realLedger, ops)).toEqual([]);
  });

  it("random partial-sale sessions agree with the exact model; the whole-cent ledger does not", () => {
    let seed = 20261129;
    const rand = (n: number) => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
    let realFailures = 0, mutantCaught = 0;
    const examples: string[] = [];
    for (let session = 0; session < 400; session++) {
      const ops: Op[] = [];
      let held = 0, cash = 10_000_000;
      for (let step = 0; step < 12; step++) {
        // Up to $50.00, so cash never runs out. The ledger's minimum order is $0.01
        // (100 cc), so a price is raised just enough when the quantity is tiny.
        const priced = (qty: number) => Math.max(1 + rand(5000), Math.ceil(100 / qty));
        if (held > 1 && rand(2) === 0) {
          const qty = 1 + rand(held - 1); // partial
          const price = priced(qty);
          ops.push(sell(price, qty)); held -= qty; cash += price * qty;
        } else {
          const qty = 1 + rand(300);
          const price = priced(qty);
          if (price * qty > cash) continue;
          ops.push(buy(price, qty)); held += qty; cash -= price * qty;
        }
      }
      if (held > 0) ops.push(sell(Math.max(1 + rand(5000), Math.ceil(100 / held)), held)); // close the position
      const real = check(realLedger, ops);
      if (real.length) { realFailures++; examples.push(`${session}: ${real[0]}`); }
      if (check(wholeCentMutant, ops).length) mutantCaught++;
    }
    expect(examples.slice(0, 3)).toEqual([]);
    expect(realFailures).toBe(0);
    // Not every random session trips over a cent, but most do: the checker is not blind to the mistake.
    expect(mutantCaught).toBeGreaterThan(300);
  });
});
