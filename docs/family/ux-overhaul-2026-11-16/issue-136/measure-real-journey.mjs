// node measure-real-journey.mjs <baseUrl> <out.json>  (#136: actions and scrolling from /try/explore/real to a first paper buy)
// TEST DATA: 250.00 is the founder's manual reference from the review, typed as a user-entered price.
import { chromium } from "/home/user/cresco/apps/web/node_modules/playwright/index.mjs";
import { writeFileSync } from "node:fs";
const [base, out] = process.argv.slice(2);
const VPS = [["1440", 1440, 900, false], ["1280", 1280, 800, false], ["390", 390, 844, true], ["375", 375, 812, true]];
const b = await chromium.launch();
const results = [];
for (const [vp, w, h, m] of VPS) {
  const p = await (await b.newContext({ viewport: { width: w, height: h }, isMobile: m, hasTouch: m })).newPage();
  await p.goto(base + "/try/explore/real", { waitUntil: "networkidle" });
  await p.waitForFunction(() => document.documentElement.dataset.familyReady === "1");
  let actions = 0, scrollPx = 0, steps = [];
  const visible = async loc => (await loc.count()) > 0 && await loc.first().isVisible();
  // Bring a target into view the way a person would (scroll), count the distance, then act.
  const act = async (label, loc, fn) => {
    await loc.waitFor({ state: "visible" });
    const before = await p.evaluate(() => scrollY);
    await loc.scrollIntoViewIfNeeded();
    const after = await p.evaluate(() => scrollY);
    scrollPx += Math.abs(after - before);
    await fn(loc); actions += 1; steps.push(label);
    await p.waitForTimeout(300); // let the page finish any scroll of its own before the next measurement
  };
  // Phones: open step 2 / 3 only if the page did not open them itself.
  const openStep = async n => { const t = p.getByTestId(`step-toggle-${n}`); if (await visible(t) && (await t.getAttribute("aria-expanded")) === "false") await act(`open step ${n}`, t, l => l.click()); };
  await act("choose a reason", p.getByTestId("real-reason").getByRole("button", { name: /many people/i }), l => l.click());
  const next = p.getByTestId("real-step-1-next");
  if (await visible(next)) await act("next: read the price", next, l => l.click());
  await openStep(2);
  await act("type the price", p.getByTestId("market-price-input"), l => l.fill("250.00"));
  await act("save the price", p.getByTestId("market-quote-submit"), l => l.click());
  await openStep(3);
  await act("paper buy", p.getByTestId("market-buy"), l => l.click());
  const height = await p.evaluate(() => document.documentElement.scrollHeight);
  const heldVisible = await p.getByText(/you hold 0\.25 paper shares of AAPL/i).first().isVisible();
  results.push({ vp, actions, scrollPx, pageHeight: height, holdingVisibleAfterBuy: heldVisible, steps });
  await p.close();
}
writeFileSync(out, JSON.stringify(results, null, 1));
console.log(results.map(r => `${r.vp}: ${r.actions} actions, ${r.scrollPx}px scrolled, page ${r.pageHeight}px`).join("\n"));
await b.close();
