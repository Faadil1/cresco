"use client";

/**
 * Real companies as a guided journey: five screens, one objective each, framed like an
 * interactive lesson (progress, one illustrated card, Back / Continue). Founder-approved
 * structure after 9437bf0.
 *
 * Safeguards are unchanged and enforced in two places: the paper ledger reducer (exact
 * accounting, intent/version checks, sources, limits) and these screens' gates (no paper buy
 * without a reason, no trade without a saved, valid price). Nothing here writes to the
 * pretend-credit practice, My Key or Parent approvals.
 */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Check, Lock, Sparkles } from "lucide-react";
import { RealCompanyArt } from "@/components/illustrations/adventure-scenes";
import { FamilyRealWorldPanel, PriceChartOnDemand } from "@/components/family-real-world-panel";
import { OutboundLink } from "@/components/family-outbound-link";
import { ExplainChange, PaperNumbers, PriceForm, TradeDesk, fmt, quoteText, useCompanyChange } from "@/components/family-real-market-practice";
import { useRealJourney, useRealMarketPractice } from "@/components/family-story-provider";
import { RealityTag, Term, panel, primaryBtn, secondaryBtn } from "@/components/family-story-ui";
import { FAMILY_PILOT_BUILD } from "@/lib/family-pilot-mode";
import { COMPANY_EXPLAINERS, MONEY_TERMS, type ChooseReason } from "@/lib/family-real-company-explainers";
import { REAL_COMPANY_RESEARCH } from "@/lib/family-real-companies";
import {
  REAL_JOURNEY_STEPS, journeyPath, journeySteps, nextStep, previousStep,
  type RealJourneyCompany, type RealJourneyStep, type StepState,
} from "@/lib/family-real-journey";

/** One line of story per step: the journey reads as a short adventure, not five forms. */
const STORY_LINE: Record<RealJourneyStep, string> = {
  understand: "Every company starts with people who pay for something. Who are they here?",
  reason: "Careful investors write down why before they buy. What is your reason?",
  price: "A share price is a snapshot: a number with a date. Save one before you practise.",
  trade: "Practise with imaginary dollars. Nothing real is bought or sold.",
  outcome: "Prices move. The skill is explaining why your paper value changed.",
};

/** The company-choice reason. One shared state for the company (kept when you come back). */
export function ReasonChoices({ reasons, selected, onPick, testId }: {
  reasons: readonly ChooseReason[]; selected: string | undefined; onPick: (id: string) => void; testId: string;
}) {
  const chosen = reasons.find(item => item.id === selected);
  return (
    <>
      <div className="mt-2 grid gap-2" role="group" aria-label="Your reason for choosing this company">
        {reasons.map(item => (
          <button key={item.id} type="button" aria-pressed={selected === item.id} onClick={() => onPick(item.id)}
            className={`min-h-12 rounded-[14px] border px-3 py-2 text-left text-[15px] font-semibold leading-5 text-navy-strong ${selected === item.id ? (item.strong ? "border-green-strong bg-green-soft" : "border-orange/50 bg-yellow-soft") : "border-line bg-surface hover:border-family-action/40"}`}>
            {item.label}
          </button>
        ))}
      </div>
      {chosen ? <p role="status" data-testid={testId} data-strong={chosen.strong ? "true" : "false"} className="mt-2 rounded-[12px] bg-surface-soft p-3 text-[14px] leading-6 text-navy-strong">{chosen.feedback}</p> : null}
    </>
  );
}

/** The five steps as links (done and open ones) or plain text (locked), like a lesson's progress. */
function JourneyProgress({ company, steps, current }: { company: RealJourneyCompany; steps: StepState[]; current: RealJourneyStep }) {
  return (
    <nav aria-label="Your five steps" data-testid="real-journey">
      <ol className="grid grid-cols-5 gap-1.5">
        {steps.map(step => {
          const here = step.id === current;
          const bar = step.done ? "bg-green-strong" : here ? "bg-family-action" : "bg-line";
          const body = (
            <>
              <span aria-hidden className={`block h-2.5 w-full rounded-full ${bar}`}/>
              <span className={`mt-1 flex items-center gap-1 text-[12px] font-extrabold leading-4 ${here ? "text-family-action" : step.unlocked ? "text-navy-strong" : "text-ink-3"}`}>
                {step.done ? <Check aria-hidden className="size-3.5 shrink-0 text-green-strong" strokeWidth={3}/> : !step.unlocked ? <Lock aria-hidden className="size-3 shrink-0"/> : null}
                <span className="truncate"><span className="sm:hidden">{step.n}</span><span className="hidden sm:inline">{step.label}</span></span>
              </span>
              <span className="sr-only">Step {step.n}: {step.label} {step.done ? "(done)" : here ? "(you are here)" : step.unlocked ? "(open)" : "(locked)"}</span>
            </>
          );
          return (
            <li key={step.id} data-step={step.id} data-done={step.done ? "true" : "false"} data-unlocked={step.unlocked ? "true" : "false"}>
              {step.unlocked && !here
                ? <Link href={journeyPath(company, step.id)} data-testid={`real-progress-${step.id}`} className="block min-h-11 rounded-[10px] py-1 hover:opacity-80">{body}</Link>
                : <span aria-current={here ? "step" : undefined} data-testid={`real-progress-${step.id}`} className="block min-h-11 py-1">{body}</span>}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

/** Desktop side card: the company and what the Child has done so far, so each screen stays short. */
function JourneyNotes({ company }: { company: RealJourneyCompany }) {
  const { journey } = useRealJourney();
  const { market } = useRealMarketPractice();
  const research = REAL_COMPANY_RESEARCH.find(c => c.id === company)!;
  const explainer = COMPANY_EXPLAINERS[company];
  const reason = explainer.reasons.find(r => r.id === journey[company].reason);
  const quote = market.quotes[company];
  const shares = market.positions[company].sharesHundredths;
  return (
    <aside aria-label={`Your notes on ${research.name}`} data-testid="real-notes" className="hidden space-y-3 lg:sticky lg:top-4 lg:block">
      <div className="overflow-hidden rounded-[22px] border border-line-soft bg-surface shadow-[var(--cresco-shadow-card)]">
        <RealCompanyArt id={company} className="block h-[120px] w-full"/>
        <div className="space-y-2 p-4 text-[13px] leading-5 text-navy">
          <p className="cresco-section-kicker text-family-action">Your notes</p>
          <p><strong className="text-navy-strong">{research.name}</strong> · {research.ticker} · {research.sector}</p>
          <p><strong className="text-navy-strong">Your reason: </strong>{reason ? reason.label : "not chosen yet"}</p>
          <p><strong className="text-navy-strong">Your price: </strong>{quote ? `${fmt(quote.priceCents)} · ${quote.asOf}` : "not saved yet"}</p>
          <p><strong className="text-navy-strong">Paper shares: </strong>{(shares / 100).toFixed(2)}</p>
          <Link href="/try/explore/real" className="inline-flex min-h-11 items-center gap-1 font-bold text-family-action underline underline-offset-4">Change company</Link>
        </div>
      </div>
    </aside>
  );
}

function LockedStep({ company, step }: { company: RealJourneyCompany; step: StepState }) {
  const before = REAL_JOURNEY_STEPS.find(s => s.id === step.lockedBy)!;
  const why: Record<RealJourneyStep, string> = {
    understand: "Meet the company first.",
    reason: "First give your reason for choosing this company. A paper buy waits for it.",
    price: "First save a dated price. The paper trade needs one.",
    trade: "Make a paper trade first, so there is something to explain.",
    outcome: "",
  };
  return (
    <div className="space-y-3 text-center" data-testid="real-step-locked" data-locked-by={before.id}>
      <span aria-hidden className="mx-auto grid size-14 place-items-center rounded-full bg-family-action-soft text-family-action"><Lock className="size-6"/></span>
      <h2 className="text-[19px] font-extrabold text-navy-strong">This step opens after step {before.n}</h2>
      <p className="text-[15px] leading-6 text-navy">{why[before.id]}</p>
      <Link href={journeyPath(company, before.id)} className={primaryBtn} data-testid="real-step-locked-go">Go to step {before.n}: {before.label}<ArrowRight aria-hidden className="size-4"/></Link>
    </div>
  );
}

export function RealJourneyScreen({ company, step }: { company: RealJourneyCompany; step: RealJourneyStep }) {
  const router = useRouter();
  const { journey, journeyDispatch } = useRealJourney();
  const { market } = useRealMarketPractice();
  const research = REAL_COMPANY_RESEARCH.find(c => c.id === company)!;
  const explainer = COMPANY_EXPLAINERS[company];
  const mine = journey[company];
  const steps = journeySteps(company, mine, market);
  const here = steps.find(s => s.id === step)!;
  const meta = REAL_JOURNEY_STEPS.find(s => s.id === step)!;
  const prev = previousStep(step);
  const next = nextStep(step);
  const nextState = next ? steps.find(s => s.id === next)! : null;
  // Step 1 is done by reading it: Continue records that and opens step 2.
  const canContinue = step === "understand" ? true : here.done && Boolean(nextState);
  const blocked: Partial<Record<RealJourneyStep, string>> = {
    reason: "Pick a reason to continue",
    price: "Save a price to continue",
    trade: "Make a paper trade to continue",
  };
  const goNext = () => {
    if (!next) return;
    if (step === "understand") journeyDispatch({ type: "understood", company });
    router.push(journeyPath(company, next));
  };

  return (
    <div className="flex flex-col" data-testid="real-step-screen" data-company={company} data-step={step}>
      <header className="relative mb-3 flex items-center gap-3 overflow-hidden rounded-[24px] border border-line-soft bg-surface p-3 pr-4 shadow-[var(--cresco-shadow-card)] sm:p-4">
        <RealCompanyArt id={company} className="h-14 w-[78px] shrink-0 overflow-hidden rounded-[16px] lg:hidden"/>
        <div className="min-w-0 flex-1">
          <p className="cresco-section-kicker text-orange-text"><span className="hidden sm:inline">Real companies · </span>{research.name} · Step {meta.n} of 5</p>
          <h1 className="mt-0.5 font-display text-[clamp(22px,4vw,30px)] leading-[1.12] text-navy-strong" data-testid="real-step-title">{meta.title}</h1>
        </div>
        <span className="hidden shrink-0 sm:block"><RealityTag kind="real"/></span>
      </header>
      <JourneyProgress company={company} steps={steps} current={step}/>

      <div className="mt-3 grid gap-4 lg:grid-cols-[minmax(0,1fr)_280px] lg:items-start">
        <div className="min-w-0">
          <article className={`${panel} min-w-0 !p-4 md:!p-6`} aria-labelledby="real-step-heading" data-testid={`real-step-${step}`}>
            <p id="real-step-heading" className="mb-3 flex items-start gap-2 text-[15px] font-bold leading-6 text-navy-strong">
              <Sparkles aria-hidden className="mt-1 size-4 shrink-0 text-orange"/>{STORY_LINE[step]}
            </p>
            {!here.unlocked ? <LockedStep company={company} step={here}/> : (
              <>
                {step === "understand" ? <UnderstandStep company={company}/> : null}
                {step === "reason" ? (
                  <fieldset id={`real-reason-${company}`} data-testid="real-reason">
                    <legend className="text-[17px] font-extrabold text-navy-strong">Why would someone choose {research.name}?</legend>
                    <p className="mt-1 text-[14px] text-ink-2">This is not a quiz. Pick the reason closest to yours; you need one before a paper buy.</p>
                    <ReasonChoices reasons={explainer.reasons} selected={mine.reason} testId="real-reason-feedback"
                      onPick={id => journeyDispatch({ type: "reason", company, reason: id })}/>
                    <p className="mt-3 rounded-[14px] bg-yellow-soft p-3 text-[14px] leading-6 text-navy-strong"><strong>A question to keep asking: </strong>{research.researchQuestion}</p>
                  </fieldset>
                ) : null}
                {step === "price" ? <PriceStep company={company}/> : null}
                {step === "trade" ? <TradeDesk company={research} reasonChosen={Boolean(mine.reason)}/> : null}
                {step === "outcome" ? <OutcomeStep company={company}/> : null}
              </>
            )}
          </article>
          {/* Pinned to the bottom of the window on every size, so Continue never hides below a long step. */}
          <div className="sticky bottom-0 z-10 -mx-4 mt-3 flex flex-wrap items-center gap-3 bg-gradient-to-t from-bg via-bg to-bg/0 px-4 pb-3 pt-4 lg:mx-0 lg:px-0" data-testid="real-step-nav">
            <Link href={prev ? journeyPath(company, prev) : "/try/explore/real"} className={`${secondaryBtn} !px-4`} data-testid="real-step-back">
              <ArrowLeft aria-hidden className="size-4"/>{prev ? "Back" : "Companies"}
            </Link>
            {next ? (
              <button type="button" className={`flex-1 ${primaryBtn}`} disabled={!canContinue} onClick={goNext} data-testid="real-step-continue"
                aria-describedby={!canContinue && here.unlocked ? "real-step-continue-why" : undefined}>
                {canContinue ? <>Continue<span className="hidden sm:inline">: {nextState?.label}</span><ArrowRight aria-hidden className="size-4"/></> : "Continue"}
              </button>
            ) : (
              <Link href="/try/explore/real" className={`flex-1 ${primaryBtn}`} data-testid="real-step-continue">All companies<ArrowRight aria-hidden className="size-4"/></Link>
            )}
            {!canContinue && here.unlocked && blocked[step] ? <p id="real-step-continue-why" className="w-full text-center text-[13px] font-semibold text-ink-2" data-testid="real-step-continue-why">{blocked[step]}</p> : null}
          </div>
        </div>
        <JourneyNotes company={company}/>
      </div>
    </div>
  );
}

function UnderstandStep({ company }: { company: RealJourneyCompany }) {
  const research = REAL_COMPANY_RESEARCH.find(c => c.id === company)!;
  const explainer = COMPANY_EXPLAINERS[company];
  return (
    <div className="space-y-3 text-[15px] leading-6 text-navy" data-testid="real-active-company">
      <p className="text-[18px] font-bold leading-7 text-navy-strong" data-testid="real-in-one-sentence">{explainer.inOneSentence}</p>
      <p className="text-[13px] font-semibold text-ink-2">{research.exchange} · {research.ticker} · {research.sector}</p>
      <p><strong className="text-navy-strong">How money comes in: </strong>{explainer.moneyExample}{" "}
        <Term word="What is revenue?" definition={MONEY_TERMS.revenue} testId="term-revenue"/></p>
      <p><strong className="text-navy-strong">Who pays: </strong>{research.customers}</p>
      <FamilyRealWorldPanel key={"sec-" + company} company={research} showChart={false}/>
      <details className="rounded-[14px] border border-line-soft px-3 py-1" data-testid="real-risks">
        <summary className="flex min-h-11 cursor-pointer items-center text-[14px] font-bold text-navy-strong">What could go wrong? ({research.risksToConsider.length})</summary>
        <ul className="list-disc space-y-0.5 pb-2 pl-5 text-[14px]">
          {research.risksToConsider.map(risk => <li key={risk}>{risk}</li>)}
        </ul>
        <OutboundLink href={research.officialSource} label={research.sourceLabel}
          className="inline-flex min-h-11 items-center gap-1 text-[13px] font-bold text-family-action underline underline-offset-4"/>
      </details>
    </div>
  );
}

function PriceStep({ company }: { company: RealJourneyCompany }) {
  const research = REAL_COMPANY_RESEARCH.find(c => c.id === company)!;
  return (
    <div className="space-y-3">
      {FAMILY_PILOT_BUILD ? (
        <p className="text-[15px] leading-6 text-navy" data-testid="real-price-where">
          Your facilitator gives you a <strong>practice price card</strong>. Type its price with today&apos;s date.
          It is invented, not a real price. <Term word="What is a reference price?" definition={MONEY_TERMS.referencePrice} testId="term-reference-price"/>
        </p>
      ) : (
        <p className="text-[15px] leading-6 text-navy" data-testid="real-price-where">
          A share price is published every trading day: on the exchange&apos;s website, in financial news, or on a price chart.
          Find the latest price of {research.ticker} in US dollars, write down its date, and type both here.
          Cresco never checks it for you. <Term word="What is a reference price?" definition={MONEY_TERMS.referencePrice} testId="term-reference-price"/>
        </p>
      )}
      <PriceForm company={research} mode="first"/>
      <PriceChartOnDemand company={research}/>
    </div>
  );
}

function OutcomeStep({ company }: { company: RealJourneyCompany }) {
  const research = REAL_COMPANY_RESEARCH.find(c => c.id === company)!;
  const { journey } = useRealJourney();
  const { market } = useRealMarketPractice();
  const { change, direction } = useCompanyChange(research);
  const mine = journey[company];
  const understood = Boolean(mine.explained?.right && mine.explained.forChangeCents === change);
  const reason = COMPANY_EXPLAINERS[company].reasons.find(r => r.id === mine.reason);
  const quote = market.quotes[company];
  const holds = market.positions[company].sharesHundredths > 0;
  return (
    <div className="space-y-4">
      {holds && !direction ? (
        <div className="space-y-2" data-testid="market-explain-wait">
          <p className="text-[15px] leading-6 text-navy">
            Nothing has moved yet: your paper shares are valued at the price you bought them.
            {FAMILY_PILOT_BUILD
              ? " Ask your facilitator for the second practice price card, then type it here. Today's date is fine."
              : " Type a later price (the same date or later), then explain what changed."}
          </p>
          <PriceForm company={research} mode="later"/>
        </div>
      ) : null}
      {!holds ? (
        <p className="rounded-[14px] bg-surface-soft p-3 text-[14px] leading-6 text-navy" data-testid="market-explain-none">
          You hold no paper shares of {research.ticker} right now, so there is no paper change to explain. Make a paper buy to try again.
        </p>
      ) : null}
      <ExplainChange company={research}/>
      {direction && !understood ? (
        <details className="rounded-[14px] border border-line-soft px-3 py-1" data-testid="real-outcome-another-price">
          <summary className="flex min-h-11 cursor-pointer items-center text-[14px] font-bold text-navy-strong">Try another later price</summary>
          <div className="pb-2"><PriceForm company={research} mode="later"/></div>
        </details>
      ) : null}
      {understood ? (
        <section className="rounded-[20px] border border-green-strong/30 bg-green-soft p-4" data-testid="real-outcome-celebration" aria-labelledby="real-celebrate-title">
          <p id="real-celebrate-title" className="flex items-center gap-2 text-[18px] font-extrabold text-navy-strong"><Sparkles aria-hidden className="size-5 text-orange"/>You can explain it. That is the skill.</p>
          <p className="mt-1 text-[14px] leading-6 text-navy">Up or down, the result is not the point. Here is what you understood about {research.name}:</p>
          <ul className="mt-2 space-y-1.5 text-[14px] leading-6 text-navy-strong">
            <li className="flex gap-2"><Check aria-hidden className="mt-1 size-4 shrink-0 text-green-strong" strokeWidth={3}/>How {research.name} earns money, and who pays it.</li>
            <li className="flex gap-2"><Check aria-hidden className="mt-1 size-4 shrink-0 text-green-strong" strokeWidth={3}/>Your own reason: {reason ? <>&ldquo;{reason.label}&rdquo;</> : "given"}.</li>
            <li className="flex gap-2"><Check aria-hidden className="mt-1 size-4 shrink-0 text-green-strong" strokeWidth={3}/>A price is a number with a date{quote ? ` (yours: ${fmt(quote.priceCents)} on ${quote.asOf})` : ""}.</li>
            <li className="flex gap-2"><Check aria-hidden className="mt-1 size-4 shrink-0 text-green-strong" strokeWidth={3}/>A paper value changes when the price changes, not because the business changed that day.</li>
          </ul>
        </section>
      ) : null}
      {quote ? <p className="text-[13px] leading-5 text-ink-2">{quoteText(research, quote)}</p> : null}
      <div className="space-y-2 border-t border-line-soft pt-3">
        <p className="text-[13px] font-bold text-navy-strong">Your paper numbers (imaginary dollars)</p>
        <PaperNumbers/>
        <div className="flex flex-wrap gap-2 pt-1" data-testid="real-outcome-actions">
          <Link href={journeyPath(company, "trade")} className={`${secondaryBtn} !min-h-11 !px-4`} data-testid="real-outcome-trade">Trade again</Link>
          <Link href={journeyPath(company, "price")} className={`${secondaryBtn} !min-h-11 !px-4`} data-testid="real-outcome-price">Update the price</Link>
          <Link href="/try/portfolio/paper" className={`${secondaryBtn} !min-h-11 !px-4`}>See my paper portfolio</Link>
        </div>
      </div>
    </div>
  );
}
