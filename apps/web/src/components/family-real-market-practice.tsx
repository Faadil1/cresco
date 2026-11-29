"use client";

/**
 * Paper trading of REAL issuer names with manually entered price references.
 * Every dollar and share is imaginary. The quotes are user-entered and never
 * represented as verified market feeds. There is no network or brokerage.
 */
import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from "react";
import { PriceChartOnDemand } from "@/components/family-real-world-panel";
import { FAMILY_PILOT_BUILD } from "@/lib/family-pilot-mode";
import licensedEodJson from "@/lib/family-market-approved-snapshot.json";
import { ArrowDownRight, ArrowUpRight, RotateCcw } from "lucide-react";
import { StepPanel, Term } from "@/components/family-story-ui";
import { MONEY_TERMS } from "@/lib/family-real-company-explainers";
import { useRealMarketPractice } from "@/components/family-story-provider";
import {
  HYPOTHETICAL_REFERENCE, MAX_PRICE_CENTS, MAX_QUOTE_AGE_DAYS, QUOTE_REFERENCES, RECEIPT_LIMIT, marketTradePreview, summarizeRealMarket,
  type QuoteReference
} from "@/lib/family-real-market-sandbox";
import { REAL_COMPANY_RESEARCH, type PublicCompanyResearch } from "@/lib/family-real-companies";

type ApprovedEodQuote = {
  symbol: string; exchange: "XNAS"; currency: "USD"; priceCents: number;
  asOf: string; priceType: "END_OF_DAY_CLOSE"; source: "Marketstack EOD"
};
type ApprovedEodSnapshot = {
  status: "DISABLED" | "APPROVED_SNAPSHOT"; generatedAt: string | null;
  quotes: Partial<Record<PublicCompanyResearch["id"], ApprovedEodQuote>>;
};
const APPROVED_EOD = licensedEodJson as unknown as ApprovedEodSnapshot;
const fmt = (cents: number) => new Intl.NumberFormat("en-US", {
  style: "currency", currency: "USD", maximumFractionDigits: 2, minimumFractionDigits: 2
}).format(cents / 100);
const quantityHundredths = (value: string) => {
  if (!/^\d+(?:\.\d{1,2})?$/.test(value.trim())) return 0;
  const hundredths = Math.round(Number(value) * 100);
  return Number.isSafeInteger(hundredths) ? hundredths : 0;
};
/** Today's date in the Child's own time zone, as YYYY-MM-DD (audit F11: not UTC). */
export function localToday(now = new Date()) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}
/** How a price source is named next to a trade (provenance kept on every receipt, re-audit N4). */
export const sourceLabel = (reference: QuoteReference) =>
  reference === HYPOTHETICAL_REFERENCE ? "hypothetical practice price" : reference === "Marketstack EOD" ? "licensed EOD close" : `${reference}, entered, not verified`;
const priceCentsFromInput = (value: string) => {
  if (!/^\d+(?:\.\d{1,2})?$/.test(value.trim())) return 0;
  const cents = Math.round(Number(value) * 100);
  return Number.isSafeInteger(cents) ? cents : 0;
};

/**
 * Step 4 of the lab: the child explains a paper gain or loss. Uses only the
 * child's own entered prices; it invents no number and changes no state.
 */
function explainOptions(company: PublicCompanyResearch, direction: "up" | "down") {
  return direction === "down" ? [
    { text: `${company.name} must have lost money as a business.`, right: false,
      why: "Not necessarily. A share price can fall while a company still earns a profit. Check the SEC results in step 1: they did not change." },
    { text: "The price you entered is lower than the price you paid, so your paper shares are worth less.", right: true,
      why: "Yes. A paper loss only means today's price is below your buying price. It becomes a realized paper loss only if you sell at that price. No real money is involved here." },
    { text: "Cresco took a fee from your paper dollars.", right: false,
      why: "No. There are no fees here. The difference comes only from the two prices you entered." },
  ] : [
    { text: `${company.name}'s sales must have grown since you bought.`, right: false,
      why: "Not necessarily. Prices move for many reasons, like news and expectations. Sales are only reported in filings, like the SEC results in step 1." },
    { text: "The price you entered is higher than the price you paid, so your paper shares are worth more.", right: true,
      why: "Yes. A paper gain only means today's price is above your buying price. Prices can fall again before you sell." },
    { text: "The gain is guaranteed now.", right: false,
      why: "No. Until you sell, the gain can grow, shrink or turn into a loss." },
  ];
}

export function FamilyRealMarketPractice({ company, openStep, setOpenStep, toggle, reasonChosen = true, onNeedReason, reasonPrompt, reasonInline = true, onTradeIntent }: {
  /** Show the reason choices here at the trade (true) or only a pointer to them (false): one visible prompt at a time. */
  reasonInline?: boolean;
  /** The Child started the trade itself (quantity) while the reason is missing. */
  onTradeIntent?: () => void;
  company: PublicCompanyResearch;
  /** The same reason choices as step 1 (shared state), shown at the trade when missing. */
  reasonPrompt?: ReactNode;
  /** The Child said why they would choose this company (step 1). Paper buys wait for it. */
  reasonChosen?: boolean; onNeedReason?: () => void;
  /** Which step is open on phones (lg+ shows all). Owned by the page so step 1 can hand over. */
  openStep: number; setOpenStep: (n: number) => void; toggle: (n: number) => void;
}) {
  const { market, marketDispatch } = useRealMarketPractice();
  const [inputPrice, setInputPrice] = useState("");
  const [inputDate, setInputDate] = useState(() => localToday());
  // In the supervised pilot build the only expected source is the facilitator's invented card (re-audit N4).
  const [reference, setReference] = useState<QuoteReference>(() => QUOTE_REFERENCES[0]);
  const [quantity, setQuantity] = useState("0.25");
  const [message, setMessage] = useState("");
  const [showHistory, setShowHistory] = useState(false);
  const [explained, setExplained] = useState<number | null>(null);
  // The Child answered the reason right here at the trade: keep the confirmation visible.
  const [pickedHere, setPickedHere] = useState(false);
  const today = localToday();
  const oldestAllowed = new Date(Date.parse(today + "T00:00:00Z") - MAX_QUOTE_AGE_DAYS * 864e5).toISOString().slice(0, 10);
  // One intent, one trade (audit F2): ignore a second click on the same button for a moment,
  // and tell the ledger which state the Child saw so a duplicate dispatch is refused there too.
  const tradeLock = useRef(0);
  const [justTraded, setJustTraded] = useState<"BUY" | "SELL" | null>(null);
  useEffect(() => {
    if (!justTraded) return;
    const timer = setTimeout(() => setJustTraded(null), 700);
    return () => clearTimeout(timer);
  }, [justTraded]);
  const [confirmReset, setConfirmReset] = useState(false);
  // Reset dialog focus (re-audit N5): focus the safe choice on open, keep Tab inside, Escape cancels,
  // and focus returns to the button that opened it.
  const resetButton = useRef<HTMLButtonElement>(null);
  const keepButton = useRef<HTMLButtonElement>(null);
  const confirmButton = useRef<HTMLButtonElement>(null);
  useEffect(() => { if (confirmReset) keepButton.current?.focus(); }, [confirmReset]);
  const closeReset = () => { setConfirmReset(false); requestAnimationFrame(() => resetButton.current?.focus()); };
  const resetKeys = (event: ReactKeyboardEvent) => {
    if (event.key === "Escape") { event.preventDefault(); closeReset(); return; }
    if (event.key === "Tab") {
      event.preventDefault();
      (document.activeElement === keepButton.current ? confirmButton : keepButton).current?.focus();
    }
  };
  // A held key repeats Enter: only the first press may trade (re-audit N9).
  const ignoreRepeat = (event: ReactKeyboardEvent) => { if (event.repeat && (event.key === "Enter" || event.key === " ")) event.preventDefault(); };
  // When the reason is asked right here at the trade, bring it into view (the desk scrolls on its own on desktop).
  const needRef = useRef<HTMLDivElement>(null);
  const askingHere = !reasonChosen && reasonInline;
  useEffect(() => {
    if (askingHere) needRef.current?.scrollIntoView({ block: "nearest", behavior: "auto" });
  }, [askingHere]);
  const approvedQuote = APPROVED_EOD.status === "APPROVED_SNAPSHOT" ? APPROVED_EOD.quotes[company.id] : undefined;
  const quote = market.quotes[company.id];
  const metrics = summarizeRealMarket(market);
  const qty = quantityHundredths(quantity);
  const buy = marketTradePreview(market,{type:"trade",kind:"BUY",symbol:company.id,sharesHundredths:qty});
  const sell = marketTradePreview(market,{type:"trade",kind:"SELL",symbol:company.id,sharesHundredths:qty});
  const localPosition = market.positions[company.id];
  const dateParsed = Date.parse(inputDate + "T00:00:00.000Z");
  const validCalendarDate = /^\d{4}-\d{2}-\d{2}$/.test(inputDate) && Number.isFinite(dateParsed) &&
    new Date(dateParsed).toISOString().slice(0,10) === inputDate;
  const typedCents = priceCentsFromInput(inputPrice);
  const tooHigh = typedCents > MAX_PRICE_CENTS;
  const tooOld = validCalendarDate && inputDate < oldestAllowed;
  const inFuture = validCalendarDate && inputDate > today;
  const canSavePrice = typedCents > 0 && !tooHigh &&
    validCalendarDate && !inFuture && !tooOld && (!quote || inputDate >= quote.asOf);
  const isDateTooEarly = Boolean(quote && inputDate < quote.asOf);
  // How old the saved price is (calendar days). Shown as a warning, never used to invent a newer one.
  const quoteAgeDays = quote ? Math.max(0, Math.round((Date.parse(today + "T00:00:00Z") - Date.parse(quote.asOf + "T00:00:00Z")) / 864e5)) : null;
  // Auto-use an approved, bundled, dated EOD close when licensed rights exist.
  // Never fetch a provider from a child's browser or overwrite a same-day
  // manually entered price. This is inactive in the initial empty build.
  useEffect(() => {
    if (APPROVED_EOD.status !== "APPROVED_SNAPSHOT" || !approvedQuote ||
        approvedQuote.currency !== "USD" || approvedQuote.exchange !== "XNAS" ||
        approvedQuote.source !== "Marketstack EOD" || approvedQuote.priceType !== "END_OF_DAY_CLOSE" ||
        (quote && quote.asOf >= approvedQuote.asOf)) return;
    marketDispatch({
      type:"licensed-eod",symbol:company.id,priceCents:approvedQuote.priceCents,
      asOf:approvedQuote.asOf,reference:"Marketstack EOD",licenseConfirmed:true,today
    });
  }, [approvedQuote, company.id, marketDispatch, quote, today]);

  function saveQuote() {
    if (!canSavePrice) {
      setMessage("Enter a positive price (maximum 2 decimals) and a valid date no earlier than your last entry or later than today.");
      return;
    }
    marketDispatch({
      type:"quote",symbol:company.id,priceCents:priceCentsFromInput(inputPrice),
      asOf:inputDate,today,reference
    });
    setMessage(reference === HYPOTHETICAL_REFERENCE
      ? "Hypothetical practice price saved. It is invented, not a real price. No shares were purchased."
      : "Price reference saved as USER-ENTERED, not verified. No shares were purchased.");
    // Guide phones forward: trade next, or straight to explaining if shares are already held.
    setOpenStep(localPosition.sharesHundredths > 0 ? 4 : 3);
    // Desktop desk (audit F8): bring the trade into view inside the desk, so the Buy button is never lost below.
    requestAnimationFrame(() => requestAnimationFrame(() =>
      document.querySelector<HTMLElement>('[data-testid="market-buy"]')?.scrollIntoView({ block: "center", behavior: "auto" })));
  }

  function simulate(kind:"BUY"|"SELL", at: number) {
    const preview = kind === "BUY" ? buy : sell;
    if (!preview.allowed) {
      setMessage(preview.reason);
      return;
    }
    if (at < tradeLock.current) return; // the second click of a double-click
    tradeLock.current = at + 700;
    setJustTraded(kind);
    marketDispatch({type:"trade",kind,symbol:company.id,sharesHundredths:qty,expectedNextId:market.nextId});
    setMessage(kind + " simulated for " + fmt(preview.totalCents) + " - no real order, no Parent approval, no payment.");
    setOpenStep(4);
  }

  const position = metrics.holdings.find(h => h.id === company.id);
  // Receipts are stored newest first: the three most recent for this company (audit F3).
  const recent = market.receipts.filter(r => r.symbol === company.id).slice(0, 3);
  const truncated = market.nextId - 1 > market.receipts.length;
  const change = position?.unrealizedCents ?? null;
  const direction = change === null || change === 0 ? null : change < 0 ? "down" : "up";
  const options = direction ? explainOptions(company, direction) : [];
  const inputCls = "mt-1 block min-h-12 w-full rounded-[12px] border border-line bg-surface px-3 text-[15px] text-navy-strong";

  return (
    <div className="space-y-4 lg:contents" data-testid="real-market-sandbox" aria-label="Real company paper portfolio">
      {/* The paper trade desk (issue #136): price, trade, position and recent activity together,
          beside the learning on desktop (sticky), one step at a time on phones. */}
      <div className="space-y-4 lg:sticky lg:top-4 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:max-h-[calc(100dvh-2rem)] lg:space-y-3 lg:self-start lg:overflow-y-auto lg:rounded-[24px] lg:border lg:border-family-action/15 lg:bg-lavender-soft/50 lg:p-3" data-testid="market-workspace">
        <p className="hidden px-1 text-[13px] font-extrabold uppercase tracking-[0.08em] text-family-action lg:block">Paper trade desk · imaginary dollars</p>
        <StepPanel n={2} title="Read the price" done={Boolean(quote)} open={openStep === 2} onToggle={() => toggle(2)}
          testId="market-chart-column" ariaLabel={"Step 2: read the price of " + company.ticker}
          summary={quote ? `Your price: ${fmt(quote.priceCents)} · ${quote.asOf}` : "Type the latest price and its date"}
          hint={<>{FAMILY_PILOT_BUILD ? "Type the practice price from your facilitator's card, with today's date. It is invented, not a real price." : "a) Open the chart if you like. b) Find the latest share price in US dollars. c) Type it here with its date."} <Term word="What is a reference price?" definition={MONEY_TERMS.referencePrice} testId="term-reference-price"/></>}>
          <PriceChartOnDemand company={company} />
          <div className="rounded-[16px] bg-surface-soft p-3 md:p-4" aria-label="Enter your quote">
            <div className="grid grid-cols-2 gap-3">
              <label className="text-[13px] font-bold text-navy-strong">
                Price in USD
                <input type="text" inputMode="decimal" placeholder="e.g. 200.00" value={inputPrice}
                  onChange={event => setInputPrice(event.target.value)} data-testid="market-price-input" className={inputCls}/>
              </label>
              <label className="text-[13px] font-bold text-navy-strong">
                Date of this price
                <input type="date" value={inputDate} max={today} data-oldest={oldestAllowed}
                  min={quote?.asOf} onChange={event => setInputDate(event.target.value)}
                  data-testid="market-quote-date" className={inputCls}/>
              </label>
            </div>
            <label className="mt-3 block text-[13px] font-bold text-navy-strong">
              {FAMILY_PILOT_BUILD ? "Price source" : "Where did you read it?"}
              <select value={reference} onChange={event => setReference(event.target.value as QuoteReference)}
                className={inputCls} data-testid="market-quote-source">
                {QUOTE_REFERENCES.map(name => <option key={name} value={name}>{name}</option>)}
              </select>
            </label>
            {inputPrice.trim() && !(typedCents > 0) ? <p className="mt-2 text-[13px] font-semibold text-loss-text" data-testid="market-price-error">Type the price as a number in dollars, like 182.50.</p> : null}
            {tooHigh ? <p className="mt-2 text-[13px] font-semibold text-loss-text" data-testid="market-price-too-high">That is more than the maximum of $1,000,000.00. Check the price you read.</p> : null}
            {isDateTooEarly ? <p className="mt-2 text-[13px] text-loss-text">Choose the same or a later date than the last saved price.</p> : null}
            {inFuture ? <p className="mt-2 text-[13px] font-semibold text-loss-text" data-testid="market-date-future">That date is in the future. Use the date you read the price.</p> : null}
            {tooOld ? <p className="mt-2 text-[13px] font-semibold text-loss-text" data-testid="market-date-too-old">That price is more than {MAX_QUOTE_AGE_DAYS} days old. Use a recent price, from {oldestAllowed} or later.</p> : null}
            <button type="button" onClick={saveQuote} disabled={!canSavePrice}
              className="mt-3 min-h-12 w-full rounded-full bg-family-action px-4 text-[15px] font-bold text-white disabled:opacity-50"
              data-testid="market-quote-submit">Save this price</button>
            {approvedQuote ? <p className="mt-2 text-[13px] font-semibold text-green-strong" data-testid="market-approved-quote">
              Approved Marketstack EOD close (not live): {fmt(approvedQuote.priceCents)} dated {approvedQuote.asOf}.
              {APPROVED_EOD.status === "APPROVED_SNAPSHOT" ? " Applied when not superseded by a newer quote." : " Disabled."}
            </p> : null}
            <p className="mt-2 text-[13px] leading-5 text-navy" data-testid="market-current-quote">
              {quote
                ? quote.reference === HYPOTHETICAL_REFERENCE
                  ? "Hypothetical practice price for " + company.ticker + ": " + fmt(quote.priceCents) + " · " + quote.asOf + " (INVENTED, NOT A REAL PRICE)"
                  : (quote.provenance === "LICENSED_EOD_SNAPSHOT" ? "Licensed EOD close " : "User-entered ") + company.ticker + ": " + fmt(quote.priceCents) + " · " + quote.asOf + " · " + quote.reference + (quote.provenance === "LICENSED_EOD_SNAPSHOT" ? " (DATED CLOSE, NOT LIVE)" : " (NOT VERIFIED)")
                : "No price recorded yet. Save a price to unlock the paper trade."}
            </p>
            <p className="mt-2 flex items-start gap-2 rounded-[12px] bg-surface px-3 py-2 text-[13px] leading-5 text-ink-2" data-testid="market-source-status" data-status={APPROVED_EOD.status === "APPROVED_SNAPSHOT" ? "licensed" : "manual-only"}>
              <span aria-hidden className={`mt-1.5 size-2 shrink-0 rounded-full ${APPROVED_EOD.status === "APPROVED_SNAPSHOT" ? "bg-green-strong" : "bg-ink-3"}`}/>
              {APPROVED_EOD.status === "APPROVED_SNAPSHOT"
                ? `Automatic prices: a licensed end-of-day close (not live)${approvedQuote ? `, dated ${approvedQuote.asOf}` : ""}.`
                : FAMILY_PILOT_BUILD
                  ? "In this supervised session every price is an invented practice price from your facilitator. No real prices are used."
                  : "Automatic prices: not available yet (waiting for a data licence). Type the price you read and its date."}
            </p>
            {quoteAgeDays !== null && quoteAgeDays > 7 ? (
              <p className="mt-2 rounded-[12px] bg-yellow-soft px-3 py-2 text-[13px] font-semibold leading-5 text-navy-strong" data-testid="market-price-stale">
                Your price is {quoteAgeDays} days old. Prices change: type a newer one with today&apos;s date before you judge a gain or loss.
              </p>
            ) : null}
          </div>
        </StepPanel>

        <StepPanel n={3} title="Try a paper trade" done={market.receipts.some(r => r.symbol === company.id)} open={openStep === 3} onToggle={() => toggle(3)}
          testId="market-order-column" ariaLabel="Paper trade"
          summary={`${fmt(metrics.cashCents)} to use · you hold ${(localPosition.sharesHundredths / 100).toFixed(2)} ${company.ticker}`}
          hint={<>You have <strong className="text-navy-strong">{fmt(metrics.cashCents)}</strong> imaginary dollars. Fractions like 0.25 shares are fine.</>}>
          <label className="block text-[13px] font-bold text-navy-strong">
            Shares of {company.ticker}
            <input type="text" inputMode="decimal" value={quantity} onChange={event => { setQuantity(event.target.value); if (!reasonChosen) onTradeIntent?.(); }} onFocus={() => { if (!reasonChosen) onTradeIntent?.(); }}
              data-testid="market-quantity-input" className={inputCls}/>
          </label>
          <p className="rounded-[12px] bg-surface-soft px-3 py-2 text-[14px] leading-6 text-navy" data-testid="market-trade-preview">
            {buy.allowed ? "This would cost " + fmt(buy.totalCents) + " of imaginary dollars." : buy.reason}
          </p>
          {!reasonChosen || pickedHere ? (
            <div ref={needRef} onClickCapture={() => setPickedHere(true)}
              className={`rounded-[14px] border px-3 py-3 text-[14px] leading-6 text-navy-strong ${reasonChosen ? "border-green/40 bg-green-soft" : "border-orange/40 bg-yellow-soft"}`}
              data-testid="market-need-reason" data-met={reasonChosen ? "true" : "false"} role="group" aria-labelledby={`need-reason-${company.id}`}>
              <p id={`need-reason-${company.id}`} className="font-bold">
                {reasonChosen ? "Reason saved. Paper buy is unlocked." : `One thing before you buy: why would you choose ${company.name}?`}
              </p>
              {!reasonChosen ? <p className="text-[13px] text-ink-2">Pick the reason closest to yours. Your price and number of shares stay as they are.</p> : null}
              {reasonInline || reasonChosen ? reasonPrompt : null}
              {onNeedReason && !reasonChosen ? (
                <button type="button" onClick={onNeedReason} data-testid="market-need-reason-jump"
                  className="mt-1 inline-flex min-h-11 items-center text-[14px] font-bold text-family-action underline underline-offset-4">
                  {reasonInline ? "See this question in step 1, with the company facts" : "Answer it with the company facts"}
                </button>
              ) : null}
            </div>
          ) : null}
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onKeyDown={ignoreRepeat} onClick={event => simulate("BUY", event.timeStamp)} disabled={!buy.allowed || !reasonChosen || justTraded !== null} data-testid="market-buy"
              className="inline-flex min-h-12 items-center justify-center gap-1 rounded-full bg-green-strong px-3 text-[15px] font-bold text-white disabled:opacity-40">
              <ArrowUpRight aria-hidden className="size-4"/>{justTraded === "BUY" ? "Bought" : "Paper buy"}
            </button>
            <button type="button" onKeyDown={ignoreRepeat} onClick={event => simulate("SELL", event.timeStamp)} disabled={!sell.allowed || justTraded !== null} data-testid="market-sell"
              className="inline-flex min-h-12 items-center justify-center gap-1 rounded-full border border-line bg-surface px-3 text-[15px] font-bold text-navy-strong disabled:opacity-40">
              <ArrowDownRight aria-hidden className="size-4"/>{justTraded === "SELL" ? "Sold" : "Paper sell"}
            </button>
          </div>
          <div className="rounded-[14px] bg-surface-soft px-3 py-2.5 text-[13px] leading-5 text-navy" data-testid="market-desk-position">
            <p className="font-bold text-navy-strong" data-testid="market-selected-holding">You hold {(localPosition.sharesHundredths / 100).toFixed(2)} paper shares of {company.ticker}.</p>
            {position ? (
              <p>Cost {fmt(position.costBasisCents)} · value {position.valueCents === null ? "needs a price" : fmt(position.valueCents)}
                {position.unrealizedCents !== null ? <> · {position.unrealizedCents >= 0 ? "+" : "−"}{fmt(Math.abs(position.unrealizedCents))} on paper</> : null}
                <span className="block text-[12px] text-ink-2">Paper value = your shares × your typed price. Cash left: {fmt(metrics.cashCents)}. Shown rounded to the cent; the paper ledger keeps exact amounts.</span></p>
            ) : <p className="text-ink-2">Cash: {fmt(metrics.cashCents)} imaginary dollars.</p>}
            {recent.length ? (
              <ul className="mt-1.5 space-y-0.5 border-t border-line-soft pt-1.5" data-testid="market-desk-activity" aria-label={`Recent paper activity for ${company.ticker}`}>
                {recent.map(r => <li key={r.id}>Paper {r.kind === "BUY" ? "buy" : "sell"} · {(r.sharesHundredths / 100).toFixed(2)} at {fmt(r.priceCents)} · {r.asOf} · {sourceLabel(r.reference)}</li>)}
              </ul>
            ) : null}
          </div>
        </StepPanel>
        {/* In the desk so the result of a trade is never off-screen. */}
        {message ? <p role="status" data-testid="market-action-feedback"
          className="rounded-[12px] border border-line-soft bg-blue-soft p-3 text-[13px] font-semibold text-navy-strong">{message}</p> : null}
      </div>

      <StepPanel n={4} title="Explain the result" done={explained !== null && options[explained]?.right} open={openStep === 4} onToggle={() => toggle(4)}
        testId="market-holdings" ariaLabel="Explain the result" className="lg:col-start-1"
        summary={metrics.unrealizedCents !== null && metrics.holdings.length ? `Gain or loss now: ${fmt(metrics.unrealizedCents)}` : "Why did your paper value move?"}
        hint="Change the price later (a new date), then explain why your paper value moved.">
        <dl className="grid grid-cols-2 gap-2 md:grid-cols-4" data-testid="market-summary">
          {([
            ["Portfolio value", metrics.equityCents, "market-equity"],
            ["Imaginary cash", metrics.cashCents, "market-cash"],
            ["Gain or loss now", metrics.unrealizedCents, "market-unrealized"],
            ["Since the start", metrics.changeFromStartCents, "market-return"],
          ] as const).map(([label, value, id]) => (
            <div key={id} className="rounded-[14px] bg-surface-soft px-3 py-2 md:p-3">
              <dt className="text-[13px] font-semibold text-ink-2">{label}</dt>
              <dd className="text-[17px] font-extrabold text-navy-strong md:mt-0.5 md:text-[19px]" data-testid={id}>{value === null ? "Needs a price" : fmt(value)}</dd>
            </div>
          ))}
        </dl>
        {metrics.holdings.length ? (
          <ul className="space-y-2">
            {metrics.holdings.map(h => {
              const name = REAL_COMPANY_RESEARCH.find(c => c.id === h.id)?.name ?? h.id;
              return (
                <li key={h.id} className="grid gap-1 rounded-[14px] bg-surface-soft p-3 text-[13px] text-navy sm:grid-cols-[1fr_auto]">
                  <span><strong className="block text-[15px] text-navy-strong">{name}</strong>
                    {(h.sharesHundredths / 100).toFixed(2)} paper shares · cost {fmt(h.costBasisCents)}</span>
                  <span className="sm:text-right">
                    <strong className="block text-[15px] text-navy-strong">{h.valueCents === null ? "No valuation" : fmt(h.valueCents)}</strong>
                    {h.unrealizedCents === null ? "No price yet" : (h.unrealizedCents >= 0 ? "+" : "") + fmt(h.unrealizedCents) + " · price dated " + h.quote?.asOf}
                  </span>
                </li>
              );
            })}
          </ul>
        ) : <p className="text-[14px] leading-6 text-ink-2">No paper positions yet. Save a price and make a paper buy to see this change.</p>}

        {direction ? (
          <fieldset className="rounded-[16px] border border-family-action/25 bg-family-action-soft/50 p-3 md:p-4" data-testid="market-explain">
            <legend className="px-1 text-[15px] font-extrabold text-navy-strong">
              Your paper {company.ticker} is {direction} {fmt(Math.abs(change ?? 0))}. Why?
            </legend>
            <div className="mt-1 grid gap-2">
              {options.map((option, index) => (
                <button key={option.text} type="button" aria-pressed={explained === index} onClick={() => setExplained(index)}
                  className={`min-h-12 rounded-[14px] border bg-surface p-3 text-left text-[14px] font-semibold leading-5 text-navy-strong ${explained === index ? "border-family-action" : "border-line"}`}>
                  {option.text}
                </button>
              ))}
            </div>
            {explained !== null ? (
              <p role="status" data-testid="market-explain-feedback" className={`mt-2 rounded-[12px] p-3 text-[14px] leading-6 ${options[explained].right ? "bg-green-soft" : "bg-yellow-soft"} text-navy-strong`}>
                {options[explained].why}
              </p>
            ) : null}
          </fieldset>
        ) : position ? (
          <p className="rounded-[14px] bg-surface-soft p-3 text-[14px] leading-6 text-navy" data-testid="market-explain-wait">
            Nothing has moved yet. Come back with a newer price (a later date), then explain what changed.
            <button type="button" onClick={() => setOpenStep(2)} className="mt-1 block min-h-11 text-[14px] font-bold text-family-action underline underline-offset-4 lg:hidden">Enter a newer price</button>
          </p>
        ) : null}

        <div className="flex flex-wrap items-center gap-x-4">
          <button type="button" onClick={() => setShowHistory(v => !v)} aria-expanded={showHistory}
            className="min-h-11 text-[14px] font-bold text-family-action underline underline-offset-4">
            {showHistory ? "Hide paper activity" : "View paper activity (" + market.receipts.length + ")"}
          </button>
          <button type="button" ref={resetButton} onClick={() => setConfirmReset(true)} aria-expanded={confirmReset} aria-haspopup="dialog"
            className="flex min-h-11 items-center gap-1 text-[14px] font-semibold text-loss-text underline underline-offset-4"
            data-testid="market-reset"><RotateCcw aria-hidden className="size-4"/>Restart paper portfolio</button>
        </div>
        {confirmReset ? (
          <div role="alertdialog" aria-labelledby="reset-title" aria-describedby="reset-desc" onKeyDown={resetKeys} className="rounded-[14px] border border-loss/30 bg-loss-soft p-3" data-testid="market-reset-confirm-box">
            <p id="reset-title" className="text-[14px] font-bold text-navy-strong">Restart the paper portfolio?</p>
            <p id="reset-desc" className="text-[13px] leading-5 text-navy">This erases every paper trade, price and position and puts back $1,000.00 of imaginary dollars. Your pretend credits and My Key are not touched.</p>
            <div className="mt-2 flex flex-wrap gap-2">
              <button type="button" data-testid="market-reset-confirm" ref={confirmButton}
                onClick={() => {marketDispatch({type:"reset"});setExplained(null);closeReset();setMessage("Paper portfolio restarted; your original fictional credits and Parent/My Key were not changed.");}}
                className="min-h-11 rounded-full bg-loss px-4 text-[14px] font-bold text-white">Yes, restart</button>
              <button type="button" ref={keepButton} onClick={closeReset} data-testid="market-reset-cancel"
                className="min-h-11 rounded-full border border-line bg-surface px-4 text-[14px] font-bold text-navy-strong">Keep my portfolio</button>
            </div>
          </div>
        ) : null}
        {showHistory ? (
          <ul className="space-y-1" data-testid="market-history">
            {market.receipts.length ? market.receipts.map(receipt => (
              <li key={receipt.id} className="text-[13px] leading-5 text-navy">
                {receipt.kind} · {REAL_COMPANY_RESEARCH.find(c => c.id === receipt.symbol)?.ticker} ·
                {" "}{(receipt.sharesHundredths / 100).toFixed(2)} imaginary shares at {fmt(receipt.priceCents)}
                {" "}({receipt.asOf}, {sourceLabel(receipt.reference)}) · {fmt(receipt.totalCents)} · NO ORDER
              </li>
            )) : <li className="text-[13px] text-ink-2">No activity yet.</li>}
            {truncated ? <li className="text-[13px] font-semibold text-ink-2" data-testid="market-history-truncated">Showing the latest {RECEIPT_LIMIT} paper trades. Older ones are no longer listed in this tab; your totals still include them.</li> : null}
          </ul>
        ) : null}
      </StepPanel>
    </div>
  );
}
