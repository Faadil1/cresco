"use client";

/**
 * Real-world learning: official SEC annual facts and, in normal builds only, an
 * opt-in third-party price chart (separate module). Neither source is imported
 * into the paper trade engine. No third-party request happens before the
 * visitor asks for the chart, and the supervised pilot build has no chart.
 */
import { useState } from "react";
import { LineChart, ShieldCheck } from "lucide-react";
import snapshotJson from "@/lib/family-sec-snapshot.json";
import verified10kJson from "@/lib/family-sec-verified-10k.json";
import type { PublicCompanyResearch } from "@/lib/family-real-companies";
import { MONEY_TERMS, profitPerHundred } from "@/lib/family-real-company-explainers";
import { Term } from "@/components/family-story-ui";
import { FAMILY_PILOT_BUILD } from "@/lib/family-pilot-mode";
import { ThirdPartyChartLive } from "@/components/family-third-party-chart";
import { OutboundLink } from "@/components/family-outbound-link";

type AnnualFact = {
  valueUSD: number;
  start: string;
  end: string;
  filed: string;
  form: string;
  accession: string;
  taxonomy: string;
  tag: string;
};
type CompanyFacts = {
  status: "AVAILABLE" | "UNAVAILABLE";
  cik: string;
  filingUrl?: string;
  annualRevenue: AnnualFact | null;
  annualNetIncome: AnnualFact | null;
};
type SecSnapshot = {
  schemaVersion: number;
  generatedAt: string | null;
  companies: Partial<Record<PublicCompanyResearch["id"], CompanyFacts>>;
};
const IMPORTED_SEC = snapshotJson as unknown as SecSnapshot;
const VERIFIED_SEC = verified10kJson as unknown as SecSnapshot;
// A manual, filing-linked verified snapshot is shown until a reviewed API import exists.
const SEC = IMPORTED_SEC.generatedAt ? IMPORTED_SEC : VERIFIED_SEC;

const USD = new Intl.NumberFormat("en-US", {
  style: "currency", currency: "USD", notation: "compact", maximumFractionDigits: 2
});

/**
 * The optional chart. In the supervised pilot build (re-audit N1) the live chart module is not
 * used at all, so the bundler drops it: no third-party chart code or address is in that build.
 */
export const PriceChartOnDemand = FAMILY_PILOT_BUILD ? ChartsOffForPilot : ThirdPartyChartLive;

function ChartsOffForPilot({ company }: { company: PublicCompanyResearch }) {
  return (
    <section className="rounded-[16px] border border-line-soft bg-surface-soft p-3" data-testid={"real-chart-" + company.id}>
      <p className="flex items-center gap-2 text-[14px] font-extrabold text-navy-strong">
        <LineChart aria-hidden className="size-4 text-ink-3" />
        {company.ticker} price chart
      </p>
      <p className="mt-1 text-[13px] leading-5 text-navy" data-testid={"real-chart-off-" + company.id}>
        Charts are turned off in this supervised session. Use the practice price your facilitator gives you, and choose &ldquo;Hypothetical practice price&rdquo; as the source.
      </p>
    </section>
  );
}


export function FamilyRealWorldPanel({ company, showChart = true }: { company: PublicCompanyResearch; showChart?: boolean }) {
  const facts = SEC.companies[company.id];
  const revenue = facts?.annualRevenue ?? null;
  const netIncome = facts?.annualNetIncome ?? null;
  const [answer, setAnswer] = useState<"yes" | "no" | null>(null);
  const secHref = facts?.filingUrl ?? ("https://www.sec.gov/edgar/browse/?CIK=" + (facts?.cik ?? {
    apple:"0000320193", microsoft:"0000789019", costco:"0000909832", shopify:"0001594805"
  }[company.id]));

  return (
    <div data-testid={"real-learning-" + company.id}>
      <section className="rounded-[16px] border border-line-soft bg-surface-soft p-3 md:p-4"
        data-testid={"real-sec-" + company.id}>
        <p className="flex items-center gap-2 text-[14px] font-extrabold text-navy-strong">
          <ShieldCheck aria-hidden className="size-4 text-green-strong" />
          Official SEC results
        </p>
        {revenue ? (
          <>
            <p className="mt-1 text-[13px] leading-5 text-ink-2">
              Annual fiscal period ending {revenue.end} · {revenue.form} filed {revenue.filed} · USD
            </p>
            <dl className="mt-3 grid grid-cols-2 gap-2">
              <div className="rounded-[12px] bg-white p-3">
                <dt className="text-[13px] font-semibold text-ink-2">Revenue: money customers paid</dt>
                <dd className="mt-1 text-[20px] font-extrabold text-navy-strong" data-testid={"real-revenue-" + company.id}>
                  {USD.format(revenue.valueUSD)}
                </dd>
              </div>
              <div className="rounded-[12px] bg-white p-3">
                <dt className="text-[13px] font-semibold text-ink-2">Profit: money left after costs</dt>
                <dd className="mt-1 text-[20px] font-extrabold text-navy-strong">
                  {netIncome ? USD.format(netIncome.valueUSD) : "Not available"}
                </dd>
              </div>
            </dl>
            {netIncome ? (
              <p className="mt-2 rounded-[12px] bg-white px-3 py-2 text-[14px] leading-6 text-navy-strong" data-testid={"real-profit-per-100-" + company.id}>
                Out of every $100 customers paid, about <strong>${profitPerHundred(revenue.valueUSD, netIncome.valueUSD)}</strong> was left as profit that year.{" "}
                <Term word="What is profit?" definition={MONEY_TERMS.profit}/>
              </p>
            ) : null}
            <p className="mt-2 text-[12px] leading-5 text-ink-2">
              Annual SEC filing facts · not live market data.
              Snapshot checked {SEC.generatedAt?.slice(0, 10) ?? "date unavailable"}.
              Financial figures can be restated; compare reporting periods before drawing conclusions.
            </p>
          </>
        ) : (
          <p className="mt-2 text-[12px] leading-5 text-ink-2">
            No verified SEC snapshot has been imported into this review build yet.
            We do not invent sales or profit numbers. Official filings remain accessible below.
          </p>
        )}
        <OutboundLink href={secHref} label="Read official SEC filings" pilotLabel="Official SEC filings (sec.gov)"
          className="mt-1 inline-flex min-h-11 items-center gap-1 text-[13px] font-bold text-family-action underline underline-offset-4"/>
      </section>

      <details className="mt-3 rounded-[16px] border border-family-action/25 bg-family-action-soft/40 px-3 py-1" data-testid={"real-mission-" + company.id}>
        <summary className="flex min-h-11 cursor-pointer items-center text-[14px] font-extrabold text-navy-strong">
          Try it · Can more sales mean less profit?
        </summary>
        <p className="mt-3 text-[13px] leading-6 text-navy">
          Imagine a shop sold 100 credits of goods while spending 90. Next year it sells 120,
          but spends 130. These numbers are fictional and are NOT {company.name}&apos;s results.
        </p>
        <p className="mt-2 text-[13px] font-bold text-navy-strong">Does higher revenue guarantee a higher profit?</p>
        <div className="mt-2 flex flex-wrap gap-2">
          <button type="button" aria-pressed={answer === "yes"} onClick={() => setAnswer("yes")}
            className={"min-h-11 rounded-full border bg-surface px-5 text-[14px] font-bold " + (answer === "yes" ? "border-family-action bg-family-action-soft" : "border-line-soft")}>
            Yes
          </button>
          <button type="button" aria-pressed={answer === "no"} onClick={() => setAnswer("no")}
            className={"min-h-11 rounded-full border bg-surface px-5 text-[14px] font-bold " + (answer === "no" ? "border-family-action bg-family-action-soft" : "border-line-soft")}>
            No
          </button>
        </div>
        {answer ? (
          <p className="mb-2 mt-2 rounded-[12px] bg-green-soft p-3 text-[13px] leading-5 text-navy" role="status">
            {answer === "no"
              ? "Correct. The imaginary shop went from 10 credits of profit to a loss of 10."
              : "Not necessarily. Costs can rise even faster than sales. Here the shop would lose 10 credits."}
            {" "}This answer does not change your practice credits, lesson score or Parent Key.
          </p>
        ) : null}
      </details>

      {showChart ? <PriceChartOnDemand company={company} /> : null}

    </div>
  );
}
