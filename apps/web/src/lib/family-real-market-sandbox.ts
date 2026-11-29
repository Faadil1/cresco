/**
 * Pure, offline real-company PAPER portfolio, completely separate from the
 * Cresco Family fictional-credit engine and Parent/My Key authorization.
 *
 * Prices are entered by the visitor after consulting an independent source.
 * They are NOT verified, live, licensed market data or executable quotes.
 * No brokerage, wallet, account, persistence, fetch or network.
 *
 * Money is integer USD cents; positions use hundredths of shares. All
 * transaction values are rounded to cents consistently.
 */
import type { PublicCompanyResearch } from "./family-real-companies";
import bundledSnapshot from "./family-market-approved-snapshot.json";
import { FAMILY_PILOT_BUILD } from "./family-pilot-mode";

/** The bundled, reviewed EOD snapshot. Only its quotes can ever become "licensed" (audit F16). */
export type LicensedSnapshot = { status: string; quotes: Partial<Record<string, { priceCents: number; asOf: string }>> };
export const BUNDLED_SNAPSHOT = bundledSnapshot as unknown as LicensedSnapshot;

export type MarketCompanyId = PublicCompanyResearch["id"];
export const MARKET_IDS: readonly MarketCompanyId[] = ["apple", "microsoft", "costco", "shopify"];
export type QuoteReference = "TradingView" | "Exchange website" | "Other public source" | "Hypothetical practice price" | "Marketstack EOD";
/** "Hypothetical practice price" (re-audit N4): an invented price, for example from a facilitator's card. Never a real quote. */
export const HYPOTHETICAL_REFERENCE = "Hypothetical practice price" as const;
/**
 * Sources a Child may pick, first one preselected. The supervised pilot build offers ONLY the
 * hypothetical practice price, and the reducer refuses any other source there (re-audit follow-up).
 */
export const QUOTE_REFERENCES: readonly QuoteReference[] = FAMILY_PILOT_BUILD
  ? [HYPOTHETICAL_REFERENCE]
  : ["TradingView", "Exchange website", "Other public source", HYPOTHETICAL_REFERENCE];

export type ManualQuote = {
  symbol: MarketCompanyId;
  priceCents: number;
  asOf: string;
  reference: QuoteReference;
  provenance: "USER_ENTERED_NOT_VERIFIED" | "LICENSED_EOD_SNAPSHOT";
};
export type MarketPosition = { sharesHundredths: number; costBasisCents: number };
export type MarketReceipt = {
  id: number;
  kind: "BUY" | "SELL";
  symbol: MarketCompanyId;
  sharesHundredths: number;
  priceCents: number;
  totalCents: number;
  asOf: string;
  reference: QuoteReference;
  provenance: "SIMULATION_NO_ORDER";
};
/**
 * Exact accounting (independent audit F6). A trade's value, price in cents x
 * shares in hundredths, is always a whole number of hundredths of a cent
 * ("cc"). Cash, cost basis and realized results are kept in cc, so tiny
 * fractional trades can never create or destroy value through rounding. The
 * *Cents fields are display mirrors, rounded once from the exact values.
 */
export type ExactLedger = { cashCC: number; realizedCC: number; basisCC: Record<MarketCompanyId, number> };
export type RealMarketState = {
  exact: ExactLedger;
  cashCents: number;
  positions: Record<MarketCompanyId, MarketPosition>;
  quotes: Partial<Record<MarketCompanyId, ManualQuote>>;
  receipts: MarketReceipt[];
  realizedCents: number;
  nextId: number;
};
export type RealMarketAction =
  | { type: "quote"; symbol: MarketCompanyId; priceCents: number; asOf: string; reference: QuoteReference; today: string }
  | { type: "licensed-eod"; symbol: MarketCompanyId; priceCents: number; asOf: string; today: string; reference: "Marketstack EOD"; licenseConfirmed: true }
  /**
   * expectedNextId (audit F2, re-audit N9): REQUIRED. The trade is meant for the ledger as the Child
   * saw it. A trade without it, or after another trade already landed (a double-click or a held key
   * dispatching twice from the same screen), is refused.
   */
  | { type: "trade"; kind: "BUY" | "SELL"; symbol: MarketCompanyId; sharesHundredths: number; expectedNextId: number }
  | { type: "reset" };

const isKnown = (symbol: string): symbol is MarketCompanyId => MARKET_IDS.includes(symbol as MarketCompanyId);
const goodInt = (n: number) => Number.isSafeInteger(n) && n > 0;
const dateOK = (s: string) => {
  if (typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const timestamp = Date.parse(s + "T00:00:00.000Z");
  return Number.isFinite(timestamp) && new Date(timestamp).toISOString().slice(0, 10) === s;
};
const emptyPositions = (): Record<MarketCompanyId, MarketPosition> => ({
  apple: { sharesHundredths: 0, costBasisCents: 0 },
  microsoft: { sharesHundredths: 0, costBasisCents: 0 },
  costco: { sharesHundredths: 0, costBasisCents: 0 },
  shopify: { sharesHundredths: 0, costBasisCents: 0 },
});
export const INITIAL_PAPER_CASH_CENTS = 100000; // 1,000 entirely imaginary USD
/** Largest accepted reference price ($1,000,000.00) and oldest accepted price date (audit F9/F10). */
export const MAX_PRICE_CENTS = 100000000;
export const MAX_QUOTE_AGE_DAYS = 30;
/** Receipts kept in the tab; older ones are dropped and the UI says so (audit F15). */
export const RECEIPT_LIMIT = 100;
const daysBetween = (from: string, to: string) => (Date.parse(to + "T00:00:00Z") - Date.parse(from + "T00:00:00Z")) / 86400000;
const CC = 100; // hundredths of a cent per cent
/** Display rounding, used everywhere: half away from zero, to the cent. */
export const ccToCents = (cc: number) => Math.sign(cc) * Math.round(Math.abs(cc) / CC);
export function initialRealMarketState(): RealMarketState {
  return {
    exact: { cashCC: INITIAL_PAPER_CASH_CENTS * CC, realizedCC: 0, basisCC: { apple: 0, microsoft: 0, costco: 0, shopify: 0 } },
    cashCents: INITIAL_PAPER_CASH_CENTS, positions: emptyPositions(), quotes: {}, receipts: [], realizedCents: 0, nextId: 1,
  };
}

export function marketTradePreview(state: RealMarketState, action: Omit<Extract<RealMarketAction, {type:"trade"}>, "expectedNextId">): {
  allowed: boolean; reason: string; totalCents: number; totalCC: number;
} {
  if (!isKnown(action.symbol) || !["BUY", "SELL"].includes(action.kind) ||
      !goodInt(action.sharesHundredths) || action.sharesHundredths > 1000000) {
    return { allowed: false, reason: "Choose a valid number of shares (minimum 0.01).", totalCents: 0, totalCC: 0 };
  }
  const quote = state.quotes[action.symbol];
  if (!quote || !goodInt(quote.priceCents) || !dateOK(quote.asOf)) {
    return { allowed: false, reason: "Enter a dated reference price first. No market quote is automatically supplied.", totalCents: 0, totalCC: 0 };
  }
  const totalCC = quote.priceCents * action.sharesHundredths; // exact
  const totalCents = ccToCents(totalCC);
  if (!Number.isSafeInteger(totalCC) || totalCC < CC) {
    return { allowed: false, reason: "The order amount must be at least $0.01.", totalCents: 0, totalCC: 0 };
  }
  if (action.kind === "BUY" && totalCC > state.exact.cashCC) {
    return { allowed: false, reason: "Not enough imaginary USD. Reduce the shares or choose a different company.", totalCents, totalCC };
  }
  if (action.kind === "SELL" && action.sharesHundredths > state.positions[action.symbol].sharesHundredths) {
    return { allowed: false, reason: "You cannot sell more imaginary shares than you hold.", totalCents, totalCC };
  }
  return { allowed: true, reason: "Simulation only: no order is submitted and Parent/My Key is unchanged.", totalCents, totalCC };
}

export function transitionRealMarket(state: RealMarketState, action: RealMarketAction, snapshot: LicensedSnapshot = BUNDLED_SNAPSHOT): RealMarketState {
  if (action.type === "reset") return initialRealMarketState();
  if (action.type === "licensed-eod") {
    // Provenance (audit F16): the ledger, not only the page, refuses a "licensed" price unless the
    // bundled snapshot is approved and holds exactly this symbol, price and date. DISABLED refuses all.
    const bundled = snapshot.status === "APPROVED_SNAPSHOT" ? snapshot.quotes[action.symbol] : undefined;
    if (!bundled || bundled.priceCents !== action.priceCents || bundled.asOf !== action.asOf) return state;
    if (!isKnown(action.symbol) || action.licenseConfirmed !== true ||
        action.reference !== "Marketstack EOD" ||
        !goodInt(action.priceCents) || action.priceCents > 100000000 ||
        !dateOK(action.asOf) || !dateOK(action.today) ||
        action.asOf > action.today ||
        (Date.parse(action.today + "T00:00:00Z") - Date.parse(action.asOf + "T00:00:00Z")) / 86400000 > 7) return state;
    const old=state.quotes[action.symbol];
    if(old && old.asOf >= action.asOf) return state;
    return {
      ...state,
      quotes: {
        ...state.quotes,
        [action.symbol]: {symbol:action.symbol,priceCents:action.priceCents,
          asOf:action.asOf,reference:"Marketstack EOD",provenance:"LICENSED_EOD_SNAPSHOT"}
      }
    };
  }
  if (action.type === "quote") {
    if (!isKnown(action.symbol) || !goodInt(action.priceCents) || action.priceCents > MAX_PRICE_CENTS ||
        !dateOK(action.asOf) || !dateOK(action.today) || action.asOf > action.today ||
        daysBetween(action.asOf, action.today) > MAX_QUOTE_AGE_DAYS ||
        !QUOTE_REFERENCES.includes(action.reference)) return state;
    const last = state.quotes[action.symbol];
    if (last && action.asOf < last.asOf) return state; // Never silently rewind a valued position.
    const quote: ManualQuote = {
      symbol: action.symbol, priceCents: action.priceCents, asOf: action.asOf,
      reference: action.reference, provenance: "USER_ENTERED_NOT_VERIFIED"
    };
    return { ...state, quotes: { ...state.quotes, [action.symbol]: quote } };
  }
  if (!Number.isSafeInteger(action.expectedNextId) || action.expectedNextId !== state.nextId) return state;
  const preview = marketTradePreview(state, action);
  if (!preview.allowed) return state;
  const quote = state.quotes[action.symbol]!;
  const old = state.positions[action.symbol];
  const isBuy = action.kind === "BUY";
  const sharesHundredths = old.sharesHundredths + (isBuy ? action.sharesHundredths : -action.sharesHundredths);
  const oldBasisCC = state.exact.basisCC[action.symbol];
  // Average cost: a partial sell removes basis in proportion. The proportional share is the only
  // division left; it is rounded to the nearest hundredth of a cent, never to the cent.
  const soldBasisCC = isBuy ? 0 : action.sharesHundredths === old.sharesHundredths
    ? oldBasisCC : Math.round(oldBasisCC * action.sharesHundredths / old.sharesHundredths);
  const basisCC = sharesHundredths === 0 ? 0 : isBuy ? oldBasisCC + preview.totalCC : oldBasisCC - soldBasisCC;
  const position: MarketPosition = { sharesHundredths, costBasisCents: ccToCents(basisCC) };
  const cashCC = state.exact.cashCC + (isBuy ? -preview.totalCC : preview.totalCC);
  const realizedCC = state.exact.realizedCC + (isBuy ? 0 : preview.totalCC - soldBasisCC);
  const receipt: MarketReceipt = {
    id: state.nextId, kind: action.kind, symbol: action.symbol,
    sharesHundredths: action.sharesHundredths, priceCents: quote.priceCents,
    totalCents: preview.totalCents, asOf: quote.asOf, reference: quote.reference,
    provenance: "SIMULATION_NO_ORDER"
  };
  return {
    ...state,
    exact: { cashCC, realizedCC, basisCC: { ...state.exact.basisCC, [action.symbol]: basisCC } },
    cashCents: ccToCents(cashCC),
    positions: { ...state.positions, [action.symbol]: position },
    realizedCents: ccToCents(realizedCC),
    receipts: [receipt, ...state.receipts].slice(0, RECEIPT_LIMIT),
    nextId: state.nextId + 1
  };
}

export function summarizeRealMarket(state: RealMarketState) {
  // Every total is computed in exact cc first and rounded once for display (audit F6).
  const holdings = MARKET_IDS.filter(id => state.positions[id].sharesHundredths > 0).map(id => {
    const position = state.positions[id];
    const quote = state.quotes[id] ?? null;
    const valueCC = quote ? quote.priceCents * position.sharesHundredths : null;
    const basisCC = state.exact.basisCC[id];
    return {
      id, ...position, quote, valueCC,
      valueCents: valueCC == null ? null : ccToCents(valueCC),
      unrealizedCents: valueCC == null ? null : ccToCents(valueCC - basisCC),
    };
  });
  const allPriced = holdings.every(h => h.valueCC !== null);
  const equityCC = allPriced ? state.exact.cashCC + holdings.reduce((sum, h) => sum + (h.valueCC ?? 0), 0) : null;
  const unrealizedCC = allPriced ? holdings.reduce((sum, h) => sum + (h.valueCC ?? 0) - state.exact.basisCC[h.id], 0) : null;
  return {
    holdings,
    allPriced,
    equityCents: equityCC === null ? null : ccToCents(equityCC),
    cashCents: state.cashCents,
    unrealizedCents: unrealizedCC === null ? null : ccToCents(unrealizedCC),
    realizedCents: state.realizedCents,
    changeFromStartCents: equityCC === null ? null : ccToCents(equityCC - INITIAL_PAPER_CASH_CENTS * CC),
    isUserEnteredData: true,
  };
}
