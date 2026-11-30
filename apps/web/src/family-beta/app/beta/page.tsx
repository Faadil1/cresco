import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "About this beta - Cresco Family",
  description: "What the Cresco Family public beta is, what it simulates, and what happens to your data.",
};

const section = "mt-8";
const h2 = "font-display text-[26px] leading-tight text-navy-strong";
const list = "mt-3 list-disc space-y-2 pl-5 text-[15px] leading-relaxed text-ink-2";

// Public beta disclosure. Static content: no form, no input, no request to any other site.
export default function AboutThisBeta() {
  return (
    <main id="main" className="mx-auto w-full max-w-[720px] px-5 py-10" data-testid="beta-disclosure">
      <p className="cresco-section-kicker">Cresco Family · Public beta</p>
      <h1 className="mt-3 font-display text-[40px] leading-none text-navy-strong">About this beta</h1>
      <p className="mt-4 text-[16px] leading-relaxed text-ink-2">
        Cresco Family is an early, unfinished learning tool for families. It may change or go offline at any time. Use it together: it is designed for a parent or
        guardian and a young person to explore side by side.
      </p>

      <section className={section} aria-labelledby="sim">
        <h2 id="sim" className={h2}>Everything is a simulation</h2>
        <ul className={list}>
          <li>Credits and paper dollars are pretend. There is no real money, no bank card, no wallet, no payment and no investment account.</li>
          <li>Company prices are invented practice prices that you type in. Nothing shows live or real market prices, and there are no charts.</li>
          <li>Real companies appear only as learning examples. Outside sources are named as text and are not opened from here.</li>
          <li>Nothing here is financial advice or a recommendation to buy or sell anything.</li>
        </ul>
      </section>

      <section className={section} aria-labelledby="parent">
        <h2 id="parent" className={h2}>Parent controls are simulated</h2>
        <ul className={list}>
          <li>The Parent view, My Key and approvals are part of the story. Anyone using the device can open them: there is no parent sign-in and no real authentication.</li>
          <li>They show how a family could agree limits. They do not supervise, restrict or protect a real account, because there is none.</li>
        </ul>
      </section>

      <section className={section} aria-labelledby="privacy">
        <h2 id="privacy" className={h2}>Privacy</h2>
        <ul className={list}>
          <li>No accounts, no sign-in, no invitations and no forms that ask for personal details.</li>
          <li>No analytics, advertising or tracking scripts. The app sets no cookies and makes no requests to other websites.</li>
          <li>Your progress lives only in this browser tab&apos;s memory. Closing or reloading the tab starts over; nothing is saved on our side.</li>
          <li>
            The site runs on Cloudflare. Like any website, Cloudflare receives your IP address and basic request details to deliver pages, block abuse and limit
            how fast one connection can make requests. We do not keep request logs for this site.
          </li>
        </ul>
      </section>

      <p className="mt-10">
        <Link href="/try" className="inline-flex min-h-12 items-center rounded-full bg-green-strong px-6 text-[14px] font-semibold text-white hover:bg-green">
          Start the Family story
        </Link>
      </p>
    </main>
  );
}
