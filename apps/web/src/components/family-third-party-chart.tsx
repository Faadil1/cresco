"use client";

/**
 * Normal Family builds only: the opt-in third-party price chart (TradingView).
 * Never imported by the supervised pilot build, where the bundler drops this
 * module entirely. Loading the chart is the visitor's explicit choice.
 */
import { useEffect, useRef, useState } from "react";
import { ExternalLink, LineChart } from "lucide-react";
import type { PublicCompanyResearch } from "@/lib/family-real-companies";

const MARKET_SYMBOLS: Record<PublicCompanyResearch["id"], string> = {
  apple: "NASDAQ:AAPL",
  microsoft: "NASDAQ:MSFT",
  costco: "NASDAQ:COST",
  shopify: "NASDAQ:SHOP"
};

export function ThirdPartyChartLive({ company }: { company: PublicCompanyResearch }) {
  const [open, setOpen] = useState(false);
  const host = useRef<HTMLDivElement>(null);
  const symbol = MARKET_SYMBOLS[company.id];

  useEffect(() => {
    if (!open || !host.current) return;
    const target = host.current;
    const widget = document.createElement("div");
    widget.className = "tradingview-widget-container__widget";
    const loader = document.createElement("script");
    loader.type = "text/javascript";
    loader.src = "https://s3.tradingview.com/external-embedding/embed-widget-symbol-overview.js";
    loader.async = true;
    loader.textContent = JSON.stringify({
      symbols: [[company.name, symbol + "|1D"]],
      chartOnly: false,
      width: "100%",
      height: 350,
      locale: "en",
      colorTheme: "light",
      autosize: false,
      showVolume: false,
      showMA: false,
      hideMarketStatus: false
    });
    target.replaceChildren(widget);
    target.appendChild(loader);
    return () => target.replaceChildren();
  }, [open, company.name, symbol]);

  return (
    <section className="rounded-[16px] border border-line-soft bg-surface-soft p-3" data-testid={"real-chart-" + company.id}>
      <p className="flex items-center gap-2 text-[14px] font-extrabold text-navy-strong">
        <LineChart aria-hidden className="size-4 text-family-action" />
        {company.ticker} price chart (optional)
      </p>
      {!open ? (
        <button type="button" onClick={() => setOpen(true)}
          data-testid={"real-chart-consent-" + company.id}
          className="mt-2 inline-flex min-h-11 items-center gap-2 rounded-full border border-family-action bg-surface px-4 py-2 text-[14px] font-bold text-family-action">
          Load TradingView chart
        </button>
      ) : (
        <>
          <div ref={host} className="mt-3 min-h-[350px] w-full overflow-hidden bg-white" aria-label={company.name + " chart by TradingView"}
            data-testid={"real-chart-widget-" + company.id} />
          <span className="flex flex-wrap items-center gap-x-4">
            <button type="button" onClick={() => setOpen(false)}
              className="mt-2 min-h-11 text-[13px] font-bold text-family-action underline underline-offset-4">
              Hide third-party chart
            </button>
            <a href={"https://www.tradingview.com/symbols/" + symbol.replace(":", "-") + "/"}
        target="_blank" rel="noopener noreferrer"
        className="inline-flex min-h-11 items-center gap-1 text-[13px] font-bold text-family-action underline underline-offset-4">
        View on TradingView (opens outside Cresco) <ExternalLink aria-hidden className="size-3" />
      </a>
          </span>
        </>
      )}
      <p className="mt-2 text-[12px] leading-5 text-ink-2">
        Loading the chart contacts TradingView and shares your IP address, this page URL and the viewed symbol.
        Chart data remains on TradingView; its branding and attribution must remain visible.
      </p>

    </section>
  );
}
