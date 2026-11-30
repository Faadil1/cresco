import { test, expect } from "@playwright/test";
import { PILOT, chooseReason, goRealStep, openRealStep, saveRealPrice, selectRealCompany, waitForFamilyReady } from "./family-ready.mjs";

waitForFamilyReady(test);

test("Real-world research stays offline until a chart is explicitly requested", async ({page}) => {
  const external = [];
  const forbidden = [];
  page.on("request", request => {
    const url = request.url();
    if (!url.startsWith("http://127.0.0.1:3100")) external.push(url);
    if (url.includes("/api/") || !["GET", "HEAD"].includes(request.method())) forbidden.push(url);
  });

  // Intercept the public widget script only after opt-in. No quote is invented.
  await page.route("https://s3.tradingview.com/**", route =>
    route.fulfill({status:200, contentType:"application/javascript", body:"/* network isolation test */"}));

  // Real companies are one switch away from the story companies, under Explore.
  await page.goto("/try/explore");
  await page.getByTestId("explore-sections").getByRole("link", { name: "Real companies" }).click();
  await expect(page).toHaveURL(/\/try\/explore\/real$/);
  await expect(page.getByTestId("reality-real")).toBeVisible();
  // Business first: every company opens on step 1 (official facts), before the price and the trade.
  for (const id of ["shopify", "microsoft", "costco", "apple"]) await expect(page.getByTestId("real-company-" + id)).toBeVisible();
  for (const id of ["shopify", "microsoft", "costco", "apple"]) {
    await selectRealCompany(page, id);
    await expect(page.getByTestId("real-step-screen")).toHaveAttribute("data-step", "understand");
    await expect(page.getByTestId("real-sec-" + id)).toBeVisible();
    await expect(page.getByTestId("real-revenue-" + id)).toContainText("$");
    // The price comes after the reason: step 3 is locked until then.
    await expect(page.getByTestId("real-progress-price")).not.toHaveAttribute("href", /.+/);
    await chooseReason(page);
    await goRealStep(page, "understand");
    if (PILOT) {
      // Pilot build: the SEC source is named as text, never a link; charts are off.
      await expect(page.getByTestId("real-sec-" + id).getByRole("link")).toHaveCount(0);
      await expect(page.getByTestId("real-sec-" + id).getByTestId("pilot-source-text")).toContainText(/SEC filings.*not opened in this supervised session/i);
      await openRealStep(page, 2);
      await expect(page.getByTestId("real-chart-off-" + id)).toContainText("Charts are turned off in this supervised session");
      await expect(page.getByTestId("real-chart-consent-" + id)).toHaveCount(0);
    } else {
      await expect(page.getByTestId("real-sec-" + id).getByRole("link", {name:"Read official SEC filings"})).toHaveAttribute("href", /sec\.gov/);
      await openRealStep(page, 2);
      await expect(page.getByTestId("real-chart-consent-" + id)).toBeVisible();
    }
  }
  expect(external, "No third-party requests before user action").toEqual([]);
  expect(forbidden, "No API/wallet/write calls").toEqual([]);

  await openRealStep(page, 1);
  await page.getByTestId("real-mission-apple").locator("summary").click();
  await page.getByTestId("real-mission-apple").getByRole("button",{name:"No",exact:true}).click();
  await expect(page.getByTestId("real-mission-apple")).toContainText("does not change your practice credits");
  expect(external, "The lesson remains local").toEqual([]);

  await openRealStep(page, 2);
  if (PILOT) {
    // Pilot build: there is no chart to ask for, so nothing third-party can ever load.
    await expect(page.getByTestId("real-chart-widget-apple")).toHaveCount(0);
    await expect(page.getByRole("button", { name: /chart/i })).toHaveCount(0);
    expect(external, "pilot build: still nothing third-party").toEqual([]);
    expect(forbidden).toEqual([]);
    return;
  }
  await page.getByTestId("real-chart-consent-apple").click();
  await expect(page.getByTestId("real-chart-widget-apple")).toBeVisible();
  await expect.poll(() => external.filter(url => url.startsWith("https://s3.tradingview.com/")).length)
    .toBeGreaterThan(0);
  expect(forbidden).toEqual([]);
  await page.getByRole("button",{name:"Hide third-party chart"}).click();
  await openRealStep(page, 2);
  await expect(page.getByTestId("real-chart-consent-apple")).toBeVisible();
});


test("A dated user-entered price powers a separate offline paper portfolio with P&L", async ({page}) => {
  const forbidden = [];
  page.on("request", request => {
    const url = request.url();
    if (!url.startsWith("http://127.0.0.1:3100")) forbidden.push(url);
    if (url.includes("/api/") || !["GET", "HEAD"].includes(request.method())) forbidden.push(url);
  });
  await page.goto("/try/portfolio/companies");
  await expect(page.getByTestId("real-paper-strip")).toContainText("$1,000.00");
  await selectRealCompany(page, "apple");
  await chooseReason(page);
  // No saved price yet: the paper trade screen stays locked.
  await expect(page.getByTestId("real-progress-trade")).not.toHaveAttribute("href", /.+/);
  await openRealStep(page, 2);
  await expect(page.getByTestId("market-current-quote")).toContainText("No price recorded");
  await page.getByTestId("market-price-input").fill("200.00");
  await page.getByTestId("market-quote-submit").click();
  await expect(page.getByTestId("market-current-quote")).toContainText(PILOT ? /hypothetical practice price.*INVENTED, NOT A REAL PRICE/i : /user-entered/i);
  await expect(page.getByTestId("market-current-quote")).toContainText("$200.00");
  await openRealStep(page, 3);
  await page.getByTestId("market-quantity-input").fill("0.50");
  await expect(page.getByTestId("market-trade-preview")).toContainText("$100.00");
  await page.getByTestId("market-buy").click();
  await expect(page.getByTestId("market-action-feedback")).toContainText("no real order");
  await expect(page.getByTestId("market-selected-holding")).toContainText("0.50 paper shares");
  await openRealStep(page, 4);
  await expect(page.getByTestId("market-cash")).toContainText("$900.00");
  await expect(page.getByTestId("market-equity")).toContainText("$1,000.00");

  // Change only the manual reference price. Cash and positions do not trade.
  await openRealStep(page, 2);
  await page.getByTestId("market-price-input").fill("180.00");
  await page.getByTestId("market-quote-submit").click();
  await openRealStep(page, 4);
  await expect(page.getByTestId("market-cash")).toContainText("$900.00");
  await expect(page.getByTestId("market-equity")).toContainText("$990.00");
  await expect(page.getByTestId("market-unrealized")).toContainText("-$10.00");
  await openRealStep(page, 3);
  await page.getByTestId("market-quantity-input").fill("0.25");
  await page.getByTestId("market-sell").click();
  await expect(page.getByTestId("market-selected-holding")).toContainText("0.25 paper shares");

  // Step 5: the child explains the paper loss; nothing is invented or changed.
  await openRealStep(page, 4);
  await expect(page.getByTestId("market-cash")).toContainText("$945.00");
  await expect(page.getByTestId("market-explain")).toContainText(/down \$5\.00/);
  await page.getByTestId("market-explain").getByRole("button", { name: /lost money as a business/i }).click();
  await expect(page.getByTestId("market-explain-feedback")).toContainText(/not necessarily/i);
  await openRealStep(page, 4);
  await page.getByTestId("market-explain").getByRole("button", { name: /lower than the price you paid/i }).click();
  await expect(page.getByTestId("market-explain-feedback")).toContainText(/paper loss/i);
  await expect(page.getByTestId("market-cash")).toContainText("$945.00");

  // Portfolio keeps the two books apart behind one switch, never summed.
  await page.getByTestId("focus-close").click(); // a step screen is framed like a lesson: close it first
  await page.locator('nav[aria-label="Main"]:visible').getByRole("link", { name: "Portfolio", exact: true }).click();
  await expect(page.getByTestId("portfolio-available")).toHaveText("100");
  await page.getByTestId("portfolio-sections").getByRole("link", {name:"Paper dollars"}).click();
  await expect(page).toHaveURL(/\/try\/portfolio\/paper$/);
  await expect(page.getByTestId("paper-cash")).toContainText("$945.00");
  await expect(page.getByTestId("paper-holdings")).toContainText("0.25 paper shares");
  // Paper sell opens Apple's own paper trade screen directly.
  await page.getByTestId("paper-sell-apple").click();
  await expect(page).toHaveURL(/\/try\/explore\/real\/apple\/trade$/);
  await expect(page.getByTestId("market-selected-holding")).toContainText("0.25 paper shares");
  await page.getByTestId("real-step-continue").click();
  await expect(page.getByTestId("market-cash")).toContainText("$945.00");
  // Restarting the whole paper book lives on the start screen and asks first (independent audit F14).
  await page.getByTestId("focus-close").click();
  await page.getByTestId("market-reset").click();
  await page.getByTestId("market-reset-confirm").click();
  await expect(page.getByTestId("real-paper-strip")).toContainText("$1,000.00");
  await expect(page.getByTestId("real-paper-strip")).toContainText("Paper positions 0");
  expect(forbidden, "Paper trading must not contact markets, wallets or any server API").toEqual([]);
});

test("paper trading blocks impossible quote, overspending and selling shares not owned", async ({page}) => {
  await page.goto("/try/portfolio/companies");
  await chooseReason(page);
  await openRealStep(page, 2);
  await page.getByTestId("market-price-input").fill("-1");
  await expect(page.getByTestId("market-quote-submit")).toBeDisabled();
  await openRealStep(page, 2);
  await page.getByTestId("market-price-input").fill("9999.00");
  await page.getByTestId("market-quote-submit").click();
  await openRealStep(page, 3);
  await page.getByTestId("market-quantity-input").fill("1");
  await expect(page.getByTestId("market-buy")).toBeDisabled();
  await expect(page.getByTestId("market-sell")).toBeDisabled();
  await expect(page.getByTestId("market-trade-preview")).toContainText("Not enough imaginary USD");
});


// The guided journey (after 9437bf0): one screen per step, price before trade, no box that scrolls
// inside the page, and Back / Continue in the same place on every step.
test("each step is its own screen: price comes before trade, nothing scrolls inside the page", async ({page}, testInfo) => {
  await page.goto("/try/portfolio/companies");
  await selectRealCompany(page, "apple");
  await chooseReason(page);
  await openRealStep(page, 2);
  await expect(page.getByTestId("real-step-screen")).toHaveAttribute("data-step", "price");
  await expect(page.getByTestId("market-quantity-input")).toHaveCount(0); // the trade is not on the price screen
  await expect(page.getByTestId("market-approved-quote")).toHaveCount(0);
  await expect(page.getByTestId(PILOT ? "real-chart-off-apple" : "real-chart-consent-apple")).toBeVisible();
  await saveRealPrice(page, "200.00", { source: PILOT ? null : "Hypothetical practice price" });
  await openRealStep(page, 3);
  await expect(page.getByTestId("market-price-input")).toHaveCount(0); // and the price form is not on the trade screen
  const nested = await page.evaluate(() => [...document.querySelectorAll("main *")].filter(el => {
    const style = getComputedStyle(el);
    return /(auto|scroll)/.test(style.overflowY) && el.scrollHeight > el.clientHeight + 2;
  }).length);
  expect(nested, "no element scrolls inside the page").toBe(0);
  const nav = await page.getByTestId("real-step-nav").boundingBox();
  expect(nav.y + nav.height).toBeLessThanOrEqual((page.viewportSize()?.height ?? 0) + 1); // Back / Continue in view
  await openRealStep(page, 1);
  await expect(page.getByTestId("real-sec-apple")).toBeVisible();
  await testInfo.attach("real-step-screen.png",{body:await page.screenshot(),contentType:"image/png"});
});
