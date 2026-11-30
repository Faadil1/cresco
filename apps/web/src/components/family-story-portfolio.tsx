"use client";

/**
 * Portfolio destination, after the original Cresco /portfolio: one summary
 * card, holdings, a what-if, then asks and receipts. Practice only: invented
 * prices, fictional credits, goal savings kept apart from practice choices.
 */
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { ArrowRight, CheckCircle2, Clock3, FlaskConical, Minus, Plus, Receipt, XCircle } from "lucide-react";
import { CardMeadow, RealCompanyArt, SavingsGardenScene } from "@/components/illustrations/adventure-scenes";
import { useFamilyStory, useRealMarketPractice } from "@/components/family-story-provider";
import {
  CompanyArt, RealityTag, SceneBanner, Segmented, SourcesNote, kicker, panel, primaryBtn, secondaryBtn, sectionTitle,
} from "@/components/family-story-ui";
import { HYPOTHETICAL_REFERENCE, summarizeRealMarket } from "@/lib/family-real-market-sandbox";
import { REAL_COMPANY_RESEARCH } from "@/lib/family-real-companies";
import { FAMILY_EXPLORE_CASES } from "@/lib/family-public-explore-data";
import {
  PRACTICE_ASSETS, evaluatePracticeScenario, initialFamilyPractice, remainingCredits, selectedPracticeGoal,
  type PracticeRequest, type PracticeScenario,
} from "@/lib/family-public-practice";
import { nextMission } from "@/lib/family-story-state";

const SCENARIOS: { id: PracticeScenario; label: string; explain: string }[] = [
  { id: "base", label: "Sample prices", explain: "The fixed invented prices from Explore. Not today's market." },
  { id: "downturn", label: "A bad month", explain: "Invented: ORC -30%, MKT -10%, BKT -15%. Not a prediction." },
  { id: "mixed", label: "A mixed month", explain: "Invented: ORC +10%, MKT -20%, BKT +2%. Different things move differently." },
];
const STATUS: Record<PracticeRequest["status"], string> = {
  pending: "Waiting for my Parent", "approved-once": "Approved once, not used yet", declined: "Declined, nothing bought",
  used: "Approval used", stale: "Expired after a Key change",
};
const fmt = (n: number) => n.toFixed(2);
const allocationTone = { ORC: "bg-blue-strong", MKT: "bg-green", BKT: "bg-yellow" } as const;
const usd = (cents: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(cents / 100);

function PortfolioHeader({ active }: { active: "pretend" | "paper" }) {
  return (
    <header className="space-y-3">
      <SceneBanner titleId="portfolio-title" title="Portfolio" kicker={active === "pretend" ? "Pretend credits" : "Paper dollars"}
        tag={<RealityTag kind={active === "pretend" ? "pretend" : "real"}/>} scene={<SavingsGardenScene className="h-full w-full"/>}
        subtitle={active === "pretend" ? "What your pretend credits are doing, and what happened to each choice." : "Your separate paper portfolio of real company names, in imaginary dollars."}/>
      <Segmented label="Portfolio sections" testId="portfolio-sections" tiles items={[
        { href: "/try/portfolio", label: "Pretend credits", active: active === "pretend", reality: "pretend", caption: "Your 100 credits and My Key" },
        { href: "/try/portfolio/paper", label: "Paper dollars", active: active === "paper", reality: "real", caption: "Real company names · imaginary $" },
      ]}/>
    </header>
  );
}

/** A small allocation ring from real state. Decorative geometry, described in words for screen readers. */
function AllocationRing({ segments, label, center }: { segments: readonly { value: number; color: string }[]; label: string; center: ReactNode }) {
  const total = segments.reduce((sum, seg) => sum + Math.max(0, seg.value), 0);
  const r = 42, c = 2 * Math.PI * r;
  let offset = 0;
  return (
    <div className="relative grid size-[132px] shrink-0 place-items-center">
      <svg viewBox="0 0 108 108" role="img" aria-label={label} className="absolute inset-0 size-full -rotate-90">
        <circle cx="54" cy="54" r={r} fill="none" stroke="#f1e8d6" strokeWidth="14"/>
        {total > 0 ? segments.map((seg, i) => {
          const len = c * Math.max(0, seg.value) / total;
          const el = <circle key={i} cx="54" cy="54" r={r} fill="none" stroke={seg.color} strokeWidth="14" strokeDasharray={`${len} ${c - len}`} strokeDashoffset={-offset}/>;
          offset += len;
          return el;
        }) : null}
      </svg>
      <div aria-hidden className="relative text-center leading-tight">{center}</div>
    </div>
  );
}

function Legend({ items }: { items: readonly { label: string; value: ReactNode; color: string }[] }) {
  return (
    <ul className="grid gap-2 text-[14px]">
      {items.map(item => (
        <li key={item.label} className="flex items-center gap-2">
          <span aria-hidden className="size-3 shrink-0 rounded-full" style={{ background: item.color }}/>
          <span className="min-w-0 flex-1 text-ink-2">{item.label}</span>
          <span className="font-extrabold text-navy-strong">{item.value}</span>
        </li>
      ))}
    </ul>
  );
}

export function PortfolioScreen() {
  const { story } = useFamilyStory();
  const p = story.practice;
  const goal = selectedPracticeGoal(p);
  const [scenario, setScenario] = useState<PracticeScenario>("base");
  const [showSample, setShowSample] = useState(false);
  const result = evaluatePracticeScenario(p, scenario);
  const delta = result.hypothetical - result.original;
  const example = evaluatePracticeScenario({ ...initialFamilyPractice(), spent: 60, holdings: { ORC: 2, MKT: 4, BKT: 1 } }, scenario);
  const held = result.assets.filter(a => p.holdings[a.code] > 0);
  const mission = nextMission(story);
  const free = remainingCredits(p);
  const assetName = (code: string) => PRACTICE_ASSETS.find(a => a.code === code)?.name ?? code;
  const activity = [
    ...p.requests.map(r => ({ kind: "ask" as const, id: r.id, r })),
    ...p.receipts.map(r => ({ kind: "receipt" as const, id: r.id, r })),
  ].sort((a, b) => b.id - a.id || (a.kind === "receipt" ? -1 : 1));
  const scenarioButtons = (
    <div role="group" aria-label="Portfolio teaching scenarios" className="flex flex-wrap gap-2">
      {SCENARIOS.map(s => (
        <button key={s.id} type="button" aria-pressed={scenario === s.id} onClick={() => setScenario(s.id)}
          className={`min-h-11 rounded-full border px-4 text-[14px] font-bold ${scenario === s.id ? "border-family-action bg-family-action-soft text-family-action" : "border-line bg-surface text-navy-strong"}`}>{s.label}</button>
      ))}
    </div>
  );
  return (
    <div className="space-y-5" data-testid="portfolio-screen">
      <PortfolioHeader active="pretend"/>

      <section className={`${panel} grid gap-5 sm:grid-cols-[auto_minmax(0,1fr)] sm:items-center`} aria-label="Practice summary" data-testid="portfolio-summary">
        <div data-testid="portfolio-allocation" className="flex justify-center">
          <AllocationRing label={`${p.saved} saved, ${p.spent} invested in practice, ${free} available out of 100 pretend credits`}
            segments={[{ value: p.saved, color: "#147b56" }, { value: p.spent, color: "#f6c76a" }, { value: free, color: "#b9a8f0" }]}
            center={<><span className="block font-display text-[26px] text-navy-strong">100</span><span className="block text-[12px] font-bold text-ink-2">pretend credits</span></>}/>
        </div>
        <div className="min-w-0">
          <p className="text-[13px] font-bold text-ink-2">My pretend credits</p>
          <h2 className="font-display text-[26px] leading-8 text-navy-strong">100 credits, three jobs</h2>
          <div className="mt-3"><Legend items={[
            { label: `Saved for ${goal.label.toLowerCase()} (never moves with prices)`, value: <>{p.saved}<span className="text-[13px] font-semibold text-ink-2">/{goal.target}</span></>, color: "#147b56" },
            { label: `In practice choices · ${held.length} holding${held.length === 1 ? "" : "s"}`, value: <span data-testid="portfolio-spent">{p.spent}</span>, color: "#f6c76a" },
            { label: `Free to use · Key: ${p.key.maxPerAction} a choice`, value: <span data-testid="portfolio-available">{free}</span>, color: "#b9a8f0" },
          ]}/></div>
        </div>
      </section>

      <section aria-labelledby="holdings-title" className={panel}>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="holdings-title" className={sectionTitle}>My practice holdings</h2>
          {held.length ? <p className="text-[13px] text-ink-2">Prices are invented examples, not a live feed.</p> : null}
        </div>
        {held.length ? (
          <>
            <div className="mt-3 space-y-2" data-testid="portfolio-what-if">
              <p className="text-[14px] font-semibold text-navy-strong">What if prices changed?</p>
              {scenarioButtons}
              <p className="text-[15px] leading-6 text-navy">
                Your {fmt(result.original)} practice credits would be worth about <strong data-testid="scenario-hypothetical">{fmt(result.hypothetical)}</strong>
                {" "}(<strong className={delta < 0 ? "text-loss-text" : delta > 0 ? "text-green-strong" : ""}>{delta >= 0 ? "+" : ""}{fmt(delta)}</strong>). Your {p.saved} saved credits do not move.
              </p>
              <p className="text-[13px] text-ink-2">{SCENARIOS.find(s => s.id === scenario)!.explain}</p>
            </div>
            <ul className="mt-4 divide-y divide-line-soft border-t border-line-soft" aria-label="Practice holdings">
              {held.map(asset => {
                const item = FAMILY_EXPLORE_CASES.find(c => c.practiceCode === asset.code)!;
                const change = asset.hypothetical - asset.cost;
                return (
                  <li key={asset.code}>
                    <Link href={`/try/explore/${item.id}`} className="flex min-h-16 items-center gap-3 py-3">
                      <span className="relative grid h-12 w-14 shrink-0 place-items-center overflow-hidden rounded-[14px]"><CardMeadow className="absolute inset-0 h-full w-full"/><CompanyArt id={item.id} name={asset.name} className="relative h-10 w-10"/></span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-[15px] font-bold text-navy-strong">{asset.name}</span>
                        <span className="block text-[13px] text-ink-2">{p.holdings[asset.code].toFixed(2)} pretend units · {Math.round(asset.weight * 100)}% of holdings · cost {fmt(asset.cost)}</span>
                      </span>
                      <span className="text-right text-[15px] font-bold text-navy-strong">{fmt(asset.hypothetical)}
                        <span className={`block text-[13px] font-semibold ${change < 0 ? "text-loss-text" : change > 0 ? "text-green-strong" : "text-ink-2"}`}>{change >= 0 ? "+" : ""}{fmt(change)}</span></span>
                    </Link>
                  </li>
                );
              })}
            </ul>
            <div className="mt-2 space-y-2" data-testid="portfolio-weights">
              <div className="flex h-3 overflow-hidden rounded-full bg-surface-soft" role="img"
                aria-label={`Practice allocation: ${held.map(asset => `${asset.name} ${Math.round(asset.weight * 100)} percent`).join(", ")}`}>
                {held.map(asset => <span key={asset.code} className={allocationTone[asset.code]} style={{ width: `${100 * asset.weight}%` }}/>)}
              </div>
              <p className="text-[14px] leading-6 text-navy">
                {held.length === 1 ? "All your practice credits depend on one invented company. A second, different holding would spread the risk." : `${Math.round(Math.max(...held.map(asset => asset.weight)) * 100)}% is in your largest holding. Spreading out changes the risk, but never removes it.`}
              </p>
            </div>
          </>
        ) : (
          <div className="mt-3 rounded-[16px] bg-surface-soft p-4" data-testid="portfolio-empty">
            <p className="text-[15px] font-semibold text-navy-strong">No practice holdings yet.</p>
            <p className="mt-1 text-[14px] leading-6 text-ink-2">Meet someone in Explore, then make a small choice inside your Key. It shows up here with a receipt.</p>
            <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
              <Link href={mission.href.startsWith("/try/explore") ? mission.href : "/try/explore"} className={primaryBtn}>Go to Explore<ArrowRight aria-hidden className="size-4"/></Link>
              <button type="button" className="min-h-11 text-left text-[14px] font-bold text-family-action underline underline-offset-4 sm:px-3"
                aria-expanded={showSample} onClick={() => setShowSample(!showSample)} data-testid="portfolio-example-toggle">
                {showSample ? "Hide the example" : "See an example portfolio"}
              </button>
            </div>
            {showSample ? (
              <section className="mt-3 rounded-[16px] border border-yellow/50 bg-surface p-4" data-testid="portfolio-example">
                <p className={`${kicker} text-orange-text`}>Example · not your holdings</p>
                <h3 className="mt-1 text-[17px] font-extrabold text-navy-strong">Three pretend holdings · 60 credits</h3>
                <p className="mt-1 text-[14px] leading-6 text-navy">20 credits in each of three invented companies. Try a month and see what changes. This example cannot spend your credits.</p>
                <div className="mt-3">{scenarioButtons}</div>
                <ul className="mt-3 space-y-2" aria-label="Example fictional holdings">
                  {example.assets.map(asset => (
                    <li key={asset.code} className="grid grid-cols-[1fr_auto] gap-2 rounded-[12px] bg-surface-soft p-3 text-[13px] text-navy-strong">
                      <span><strong className="block">{asset.name}</strong>{fmt(asset.cost)} invested</span>
                      <span className="text-right"><strong className="block">{fmt(asset.hypothetical)}</strong>after the month</span>
                    </li>
                  ))}
                </ul>
                <p className="mt-3 text-[15px] font-semibold text-navy-strong" data-testid="example-scenario-total">
                  Example total: {fmt(example.original)} invested → {fmt(example.hypothetical)} after the month.
                </p>
              </section>
            ) : null}
          </div>
        )}
      </section>

      <section aria-labelledby="activity-title" className={panel} data-testid="portfolio-activity">
        <h2 id="activity-title" className={sectionTitle}>What happened</h2>
        {activity.length ? (
          <ol className="mt-3 space-y-2" data-testid="portfolio-receipts">
            {activity.map(entry => entry.kind === "receipt" ? (
              <li key={`r${entry.id}`} className="flex items-start gap-3 rounded-[14px] bg-green-soft px-3 py-2.5 text-[14px] text-navy-strong">
                <Receipt aria-hidden className="mt-0.5 size-5 shrink-0 text-green-strong"/>
                <span><strong>Receipt #{entry.r.id}: {entry.r.amount} credits · {assetName(entry.r.asset)}</strong>
                  <span className="block text-[13px] text-navy">{entry.r.permission === "allow-once" ? "With your Parent's one-time yes" : "On your own, inside My Key"} · practice receipt, no real money</span></span>
              </li>
            ) : (
              <li key={`a${entry.id}`} data-testid="child-request-history" className="flex items-start gap-3 rounded-[14px] bg-surface-soft px-3 py-2.5 text-[14px] text-navy-strong">
                {entry.r.status === "pending" ? <Clock3 aria-hidden className="mt-0.5 size-5 shrink-0 text-orange-text"/> : entry.r.status === "declined" || entry.r.status === "stale" ? <XCircle aria-hidden className="mt-0.5 size-5 shrink-0 text-ink-2"/> : <CheckCircle2 aria-hidden className="mt-0.5 size-5 shrink-0 text-lavender"/>}
                <span><strong>Ask #{entry.r.id}: {entry.r.amount} credits · {assetName(entry.r.asset)}</strong>
                  <span className="block text-[13px] text-navy">{STATUS[entry.r.status]}</span></span>
              </li>
            ))}
          </ol>
        ) : <p className="mt-2 text-[14px] text-ink-2">Nothing yet. Your first practice choice creates a receipt here.</p>}
        {p.requests.length ? <Link href="/try/outcome" className="mt-2 inline-flex min-h-11 items-center gap-1 text-[14px] font-bold text-family-action">See the latest result<ArrowRight aria-hidden className="size-4"/></Link> : null}
      </section>
    </div>
  );
}

const PAPER_COLORS: Record<string, string> = { apple: "#5936c7", microsoft: "#5d9bd0", costco: "#cf6a3c", shopify: "#2f9e6b" };
/** Share of a total, with one decimal when needed, so the parts always add up visibly. */
const pct = (part: number, total: number) => { const v = Math.round(1000 * part / total) / 10; return `${Number.isInteger(v) ? v : v.toFixed(1)}%`; };
const signed = (cents: number) => `${cents > 0 ? "+" : cents < 0 ? "−" : ""}${usd(Math.abs(cents))}`;

/** The imaginary-USD paper book of real company names. Never summed with pretend credits. */
export function PaperPortfolioScreen() {
  const { market } = useRealMarketPractice();
  const m = summarizeRealMarket(market);
  const name = (id: string) => REAL_COMPANY_RESEARCH.find(c => c.id === id);
  // Allocation by value when every holding has a price; otherwise by cost, and it says so.
  const byValue = m.allPriced;
  const parts = [
    { label: "Imaginary cash", cents: m.cashCents, color: "#b9a8f0" },
    ...m.holdings.map(h => ({ label: `${name(h.id)?.name ?? h.id} (paper)`, cents: (byValue ? h.valueCents : h.costBasisCents) ?? 0, color: PAPER_COLORS[h.id] ?? "#147b56" })),
  ];
  const partsTotal = parts.reduce((sum, part) => sum + part.cents, 0) || 1;
  const history = [...market.receipts].sort((a, b) => b.id - a.id);
  return (
    <div className="space-y-5" data-testid="paper-portfolio-screen">
      <PortfolioHeader active="paper"/>
      <section className={`${panel} grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]`} aria-label="Paper portfolio summary">
        <div className="min-w-0">
          <p className="text-[13px] font-bold text-ink-2">Total value (imaginary dollars)</p>
          <p className="mt-0.5 font-display text-[34px] leading-10 text-navy-strong" data-testid="paper-equity">{m.equityCents === null ? "Needs a price" : usd(m.equityCents)}</p>
          <p className="text-[14px] text-ink-2">Started with {usd(100000)} · since the start: <strong className="text-navy-strong" data-testid="paper-return">{m.changeFromStartCents === null ? "Needs a price" : signed(m.changeFromStartCents)}</strong></p>
          <div className="mt-4 flex h-3.5 overflow-hidden rounded-full bg-surface-soft" role="img"
            aria-label={`Paper allocation ${byValue ? "by value" : "by cost, because a price is missing"}: ${parts.map(part => `${part.label} ${usd(part.cents)}`).join(", ")}`}>
            {parts.map(part => <span key={part.label} style={{ width: `${100 * part.cents / partsTotal}%`, background: part.color }}/>)}
          </div>
          <div className="mt-3"><Legend items={parts.map(part => ({ label: part.label, value: `${usd(part.cents)} · ${pct(part.cents, partsTotal)}`, color: part.color }))}/></div>
          {!byValue ? <p className="mt-2 text-[13px] text-ink-2">Shown by cost: one of your positions has no price yet.</p> : null}
          <p className="mt-2 text-[12px] text-ink-2" data-testid="paper-rounding-note">Amounts are shown rounded to the cent. The paper ledger keeps exact amounts, so a total can differ from the sum of rounded lines by a cent.</p>
        </div>
        <dl className="grid grid-cols-2 content-start gap-2">
          <div className="rounded-[16px] bg-surface-soft p-3"><dt className="text-[13px] font-semibold text-ink-2">Imaginary cash</dt><dd className="text-[20px] font-extrabold text-navy-strong" data-testid="paper-cash">{usd(m.cashCents)}</dd></div>
          <div className="rounded-[16px] bg-surface-soft p-3"><dt className="text-[13px] font-semibold text-ink-2">Gain or loss now</dt><dd className="text-[20px] font-extrabold text-navy-strong" data-testid="paper-unrealized">{m.unrealizedCents === null ? "Needs a price" : signed(m.unrealizedCents)}</dd></div>
          <div className="rounded-[16px] bg-surface-soft p-3"><dt className="text-[13px] font-semibold text-ink-2">Paper positions</dt><dd className="text-[20px] font-extrabold text-navy-strong">{m.holdings.length}</dd></div>
          <div className="rounded-[16px] bg-surface-soft p-3"><dt className="text-[13px] font-semibold text-ink-2">From paper sells</dt><dd className="text-[20px] font-extrabold text-navy-strong">{signed(m.realizedCents)}</dd></div>
        </dl>
      </section>

      <section className={panel} aria-labelledby="paper-holdings-title">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="paper-holdings-title" className={sectionTitle}>Paper positions</h2>
          <div className="flex gap-2">
            <Link href="/try/explore/real" className={`${m.holdings.length ? secondaryBtn : primaryBtn} !min-h-11 !px-4`} data-testid="paper-go-real">
              {m.holdings.length ? <><Plus aria-hidden className="size-4"/>Paper buy</> : <>Go to real companies<ArrowRight aria-hidden className="size-4"/></>}
            </Link>
            {m.holdings.length ? <Link href={`/try/explore/real/${m.holdings[0].id}/trade`} className={`${secondaryBtn} !min-h-11 !px-4`} data-testid="paper-go-sell"><Minus aria-hidden className="size-4"/>Paper sell</Link> : null}
          </div>
        </div>
        {m.holdings.length ? (
          <ul className="mt-3 grid gap-2" data-testid="paper-holdings">
            {m.holdings.map(h => (
              <li key={h.id} className="flex min-h-16 items-center gap-3 rounded-[18px] border border-line-soft p-2.5">
                <RealCompanyArt id={h.id} className="h-12 w-[68px] shrink-0 overflow-hidden rounded-[12px]"/>
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-bold text-navy-strong">{name(h.id)?.name} <span className="text-[13px] font-semibold text-ink-2">{name(h.id)?.ticker}</span></span>
                  <span className="block text-[13px] text-ink-2">{(h.sharesHundredths / 100).toFixed(2)} paper shares · cost {usd(h.costBasisCents)}</span>
                  {h.quote ? <span className="block text-[12px] text-ink-2" data-testid={`paper-price-source-${h.id}`}>{h.quote.reference === HYPOTHETICAL_REFERENCE ? `Hypothetical practice price ${usd(h.quote.priceCents)} from ${h.quote.asOf} · invented, not a real price` : `Your price ${usd(h.quote.priceCents)} from ${h.quote.asOf} · ${h.quote.reference} · not verified`}</span> : null}
                  <Link href={`/try/explore/real/${h.id}/trade`} className="inline-flex min-h-11 items-center gap-1 text-[13px] font-bold text-family-action underline underline-offset-4" data-testid={`paper-sell-${h.id}`}>Paper sell or buy more {name(h.id)?.ticker}</Link>
                </span>
                <span className="text-right text-[15px] font-bold text-navy-strong">{h.valueCents === null ? "No price" : usd(h.valueCents)}
                  {h.unrealizedCents !== null ? <span className={`block text-[13px] font-semibold ${h.unrealizedCents < 0 ? "text-loss-text" : "text-ink-2"}`}>{signed(h.unrealizedCents)}</span> : null}</span>
              </li>
            ))}
          </ul>
        ) : (
          <div className="mt-3 flex items-center gap-4 rounded-[18px] bg-surface-soft p-4" data-testid="paper-empty">
            <RealCompanyArt id="shopify" className="hidden h-16 w-24 shrink-0 overflow-hidden rounded-[14px] sm:block"/>
            <div>
              <p className="text-[15px] font-semibold text-navy-strong">No paper positions yet.</p>
              <p className="mt-1 text-[14px] leading-6 text-ink-2">Pick a real company, understand how it earns money, then try a paper trade.</p>
            </div>
          </div>
        )}
      </section>

      <section className={panel} aria-labelledby="paper-history-title" data-testid="paper-history">
        <h2 id="paper-history-title" className={sectionTitle}>Trade history</h2>
        {history.length ? (
          <ol className="mt-3 grid gap-2">
            {history.map(r => (
              <li key={r.id} className="flex items-start gap-3 rounded-[14px] bg-surface-soft px-3 py-2.5 text-[14px] text-navy-strong">
                <span aria-hidden className={`grid size-8 shrink-0 place-items-center rounded-full ${r.kind === "BUY" ? "bg-family-action-soft text-family-action" : "bg-yellow-soft text-orange-text"}`}>{r.kind === "BUY" ? <Plus className="size-4"/> : <Minus className="size-4"/>}</span>
                <span className="min-w-0 flex-1"><strong>Paper {r.kind === "BUY" ? "buy" : "sell"}: {(r.sharesHundredths / 100).toFixed(2)} {name(r.symbol)?.ticker} at {usd(r.priceCents)}</strong>
                  <span className="block text-[13px] text-navy">{usd(r.totalCents)} imaginary · {r.reference === HYPOTHETICAL_REFERENCE ? "hypothetical practice price" : "your price"} from {r.asOf} ({r.reference}) · simulation, no real order</span></span>
              </li>
            ))}
          </ol>
        ) : <p className="mt-2 text-[14px] text-ink-2">No paper trades yet. Each paper buy or sell appears here with its price and date.</p>}
      </section>

      <p className="flex items-start gap-3 rounded-[20px] border border-family-action/15 bg-lavender-soft p-4 text-[14px] leading-6 text-navy-strong">
        <FlaskConical aria-hidden className="mt-0.5 size-5 shrink-0 text-family-action"/>
        <span><strong>This is a simulation.</strong> You learn to invest without real money: no account, no order, no payment. These imaginary dollars are never added to your pretend credits.</span>
      </p>
      <SourcesNote>
        <p>Paper dollars are imaginary. There is no brokerage, account, order or payment, and nothing is saved after you close the tab.</p>
        <p>Prices are the ones you typed in yourself, with the date you gave. They are not verified and are not live.</p>
        <p>This book is separate from your 100 pretend credits and from My Key. It never changes them, and they are never added together.</p>
      </SourcesNote>
    </div>
  );
}
