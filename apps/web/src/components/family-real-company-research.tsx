"use client";

/**
 * Real companies, start screen: choose one of four real businesses, see where you are with
 * each, and continue the guided journey (understand → reason → price → paper trade → outcome),
 * one screen per step (family-real-journey.tsx). Returning Children resume at the right open
 * step; a held company offers its paper trade desk and price directly.
 * This screen never writes to the pretend-credit practice reducer, persists identity or grants
 * Parent authority.
 */
import Link from "next/link";
import { ArrowRight, Check } from "lucide-react";
import { CardMeadow, CityScene, RealCompanyArt } from "@/components/illustrations/adventure-scenes";
import { FAMILY_PILOT_BUILD } from "@/lib/family-pilot-mode";
import { useRealJourney, useRealMarketPractice } from "@/components/family-story-provider";
import { PaperActivityAndReset, fmt } from "@/components/family-real-market-practice";
import { RealityTag, SceneBanner, Segmented, SourcesNote } from "@/components/family-story-ui";
import { REAL_COMPANY_RESEARCH } from "@/lib/family-real-companies";
import { journeyPath, journeySteps, resumeStep, type RealJourneyCompany } from "@/lib/family-real-journey";
import { summarizeRealMarket } from "@/lib/family-real-market-sandbox";

export function ExploreSections({ active }: { active: "story" | "real" }) {
  return (
    <Segmented label="Explore sections" testId="explore-sections" tiles items={[
      { href: "/try/explore", label: "Story companies", active: active === "story", reality: "pretend", caption: "Invented people · pretend credits", art: <CardMeadow className="h-full w-full"/> },
      { href: "/try/explore/real", label: "Real companies", active: active === "real", reality: "real", caption: "Apple, Microsoft, Costco, Shopify · paper $", art: <RealCompanyArt id="costco" className="h-full w-full"/> },
    ]}/>
  );
}

export function RealCompanyResearch() {
  const { market } = useRealMarketPractice();
  const { journey } = useRealJourney();
  const metrics = summarizeRealMarket(market);

  return (
    <div className="space-y-5" data-testid="real-companies-screen">
      <header className="space-y-3">
        <SceneBanner titleId="real-title" title="Real companies" kicker="Explore" tag={<RealityTag kind="real"/>} scene={<CityScene className="h-full w-full"/>}
          subtitle="Pick a real business. In five short steps, understand it, give your reason and practise with $1,000 of imaginary dollars."/>
        <ExploreSections active="real"/>
      </header>

      <section aria-labelledby="real-choose-title" data-testid="real-company-picker">
        <h2 id="real-choose-title" className="mb-2 text-[17px] font-extrabold text-navy-strong">Choose a company</h2>
        <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {REAL_COMPANY_RESEARCH.map(company => {
            const id = company.id as RealJourneyCompany;
            const steps = journeySteps(id, journey[id], market);
            const resume = resumeStep(steps);
            const doneCount = steps.filter(s => s.done).length;
            const shares = market.positions[id].sharesHundredths;
            const started = doneCount > 0 || journey[id].understood;
            const resumeMeta = steps.find(s => s.id === resume)!;
            const status = shares > 0 ? `You hold ${(shares / 100).toFixed(2)} paper shares`
              : doneCount === 5 ? "All five steps done"
              : started ? `Next: step ${resumeMeta.n} · ${resumeMeta.label}` : "Not started";
            return (
              <li key={id} data-testid={"real-company-" + id} data-resume={resume}
                className="flex flex-col overflow-hidden rounded-[20px] border-2 border-line-soft bg-surface shadow-[var(--cresco-shadow-card)]">
                <RealCompanyArt id={id} className="block h-[72px] w-full sm:h-[104px]"/>
                <div className="flex flex-1 flex-col gap-2 p-3">
                  <div>
                    <p className="text-[16px] font-extrabold leading-5 text-navy-strong">{company.name}</p>
                    <p className="text-[12px] font-bold text-ink-2">{company.ticker} · {company.sector}</p>
                  </div>
                  <div aria-hidden className="flex gap-1">
                    {steps.map(s => <span key={s.id} className={`h-1.5 flex-1 rounded-full ${s.done ? "bg-green-strong" : "bg-line"}`}/>)}
                  </div>
                  <p className="text-[13px] font-semibold leading-5 text-navy" data-testid={"real-company-status-" + id}>
                    {shares > 0 ? <Check aria-hidden className="mr-1 inline size-3.5 text-green-strong" strokeWidth={3}/> : null}{status}
                    <span className="sr-only">. {doneCount} of 5 steps done.</span>
                  </p>
                  <Link href={journeyPath(id, resume)} data-testid={"real-company-select-" + id}
                    aria-label={`${started ? "Continue" : "Start"} with ${company.name} (${company.ticker})`}
                    className="mt-auto inline-flex min-h-11 items-center justify-center gap-1 rounded-full bg-family-action px-3 text-[14px] font-bold text-white hover:bg-family-action-hover">
                    {shares > 0 && resume === "trade" ? "Paper trade desk" : started ? "Continue" : "Start"}<ArrowRight aria-hidden className="size-4"/>
                  </Link>
                  {shares > 0 ? (
                    <div className="flex justify-center gap-3 text-[13px] font-bold">
                      <Link href={journeyPath(id, "price")} className="inline-flex min-h-11 items-center text-family-action underline underline-offset-4" data-testid={"real-company-price-" + id}>Update price</Link>
                      <Link href={journeyPath(id, "outcome")} className="inline-flex min-h-11 items-center text-family-action underline underline-offset-4" data-testid={"real-company-outcome-" + id}>Outcome</Link>
                    </div>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      <section aria-label="Your paper dollars" className="rounded-[20px] border border-line-soft bg-surface px-4 py-2 text-[14px] text-navy shadow-[var(--cresco-shadow-card)]">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-1" data-testid="real-paper-strip">
          <span><span className="text-ink-2">Imaginary cash </span><strong className="text-navy-strong" data-testid="market-cash">{fmt(metrics.cashCents)}</strong></span>
          <span><span className="text-ink-2">Paper positions </span><strong className="text-navy-strong">{metrics.holdings.length}</strong></span>
          <Link href="/try/portfolio/paper" className="ml-auto inline-flex min-h-11 items-center gap-1 font-bold text-family-action underline underline-offset-4">Portfolio · Paper dollars<ArrowRight aria-hidden className="size-4"/></Link>
        </div>
        {/* Restarting is about the whole paper book, so it lives here, not inside one company's steps. */}
        <PaperActivityAndReset/>
      </section>

      <SourcesNote testId="real-company-boundary">
        <p>Research and paper practice only. You own no real shares; there are no real orders, real balances or accounts.</p>
        <p>Paper buys and sells use imaginary USD. Prices are ones you type in with a date (unverified{FAMILY_PILOT_BUILD ? "; in this session, invented practice prices only" : ""}), or, only if licensed, a dated end-of-day close. A dated end-of-day reference is not a live price; returns here exclude dividends, splits, fees and currency changes.</p>
        <p>SEC figures are dated annual reports, updated only when the offline snapshot is refreshed and reviewed. Figures can be restated; compare reporting periods before drawing conclusions.</p>
        {FAMILY_PILOT_BUILD
          ? <p>In this supervised session there is no price chart and no link to outside websites. Every price is an invented practice price from your facilitator.</p>
          : <p>TradingView charts are optional and display-only; prices there may be delayed, and Cresco never copies them into your paper dollars, lessons or My Key. Market-price redistribution rights are not included with a free TradingView widget.</p>}
        <p>None of this changes your 100 pretend credits or My Key, and no Parent approval is involved.</p>
      </SourcesNote>
    </div>
  );
}
