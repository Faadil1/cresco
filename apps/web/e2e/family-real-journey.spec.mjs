import { test, expect } from "@playwright/test";
import { PILOT, REAL_STEPS, chooseReason, saveRealPrice, selectRealCompany, waitForFamilyReady } from "./family-ready.mjs";

waitForFamilyReady(test);

// Real companies guided journey (after 9437bf0): navigation regressions. Family Worker only.
// TEST DATA: prices are invented practice prices typed by the test.
const COMPANIES = ["apple", "microsoft", "costco", "shopify"];
const source = PILOT ? null : "Hypothetical practice price";

test("every step has its own address; unknown ones are 404; each screen has one h1 and no inner scrolling", async ({ page }) => {
  test.setTimeout(120_000);
  for (const company of COMPANIES) {
    for (const step of REAL_STEPS) {
      const response = await page.goto(`/try/explore/real/${company}/${step}`);
      expect(response?.status(), `${company}/${step}`).toBe(200);
      const screen = page.getByTestId("real-step-screen");
      await expect(screen).toHaveAttribute("data-company", company);
      await expect(screen).toHaveAttribute("data-step", step);
      await expect(page.locator("h1")).toHaveCount(1);
      expect(await page.evaluate(() => [...document.querySelectorAll("main *")].filter(el =>
        /(auto|scroll)/.test(getComputedStyle(el).overflowY) && el.scrollHeight > el.clientHeight + 2).length), `${company}/${step}: inner scrolling`).toBe(0);
      // A fresh session: only step 1 is open; every other step explains what it waits for.
      if (step === "understand") await expect(page.getByTestId("real-step-locked")).toHaveCount(0);
      else await expect(page.getByTestId("real-step-locked")).toHaveAttribute("data-locked-by", "understand");
    }
  }
  for (const bad of ["/try/explore/real/apple", "/try/explore/real/tesla/price", "/try/explore/real/apple/buy"]) {
    expect((await page.request.get(bad)).status(), bad).toBe(404);
  }
});

test("Back and Continue sit in the same place on every step, and Continue only opens what is earned", async ({ page }) => {
  await page.goto("/try/explore/real");
  await selectRealCompany(page, "microsoft");
  const positions = [];
  const record = async () => {
    const nav = page.getByTestId("real-step-nav");
    await expect(nav).toBeInViewport();
    await expect(page.getByTestId("real-step-back")).toBeVisible();
    const back = await page.getByTestId("real-step-back").boundingBox();
    positions.push(Math.round(back.x));
  };
  await record();
  await page.getByTestId("real-step-continue").click();
  await expect(page.getByTestId("real-step-screen")).toHaveAttribute("data-step", "reason");
  await record();
  await expect(page.getByTestId("real-step-continue")).toBeDisabled();
  await chooseReason(page);
  await page.getByTestId("real-step-continue").click();
  await expect(page.getByTestId("real-step-screen")).toHaveAttribute("data-step", "price");
  await record();
  await expect(page.getByTestId("real-step-continue")).toBeDisabled();
  await saveRealPrice(page, "300.00", { source });
  await page.getByTestId("real-step-continue").click();
  await expect(page.getByTestId("real-step-screen")).toHaveAttribute("data-step", "trade");
  await record();
  await expect(page.getByTestId("real-step-continue")).toBeDisabled();
  await page.getByTestId("market-buy").click();
  await page.getByTestId("real-step-continue").click();
  await expect(page.getByTestId("real-step-screen")).toHaveAttribute("data-step", "outcome");
  await record();
  expect(new Set(positions).size, "Back is in the same place on all five screens").toBe(1);
  // Back walks the steps in order, to the start screen.
  for (const step of ["trade", "price", "reason", "understand"]) {
    await page.getByTestId("real-step-back").click();
    await expect(page.getByTestId("real-step-screen")).toHaveAttribute("data-step", step);
  }
  await page.getByTestId("real-step-back").click();
  await expect(page.getByTestId("real-companies-screen")).toBeVisible();
});

test("returning resumes at the right step; repeat trades, a sell and a new price never repeat the lessons", async ({ page }) => {
  await page.goto("/try/explore/real");
  const resume = id => page.getByTestId("real-company-" + id);
  await expect(resume("costco")).toHaveAttribute("data-resume", "understand");
  await selectRealCompany(page, "costco");
  await page.getByTestId("real-step-continue").click(); // understood
  await page.getByTestId("focus-close").click();
  await expect(resume("costco")).toHaveAttribute("data-resume", "reason");
  await expect(page.getByTestId("real-company-status-costco")).toContainText(/next: step 2/i);
  await selectRealCompany(page, "costco");
  await expect(page.getByTestId("real-step-screen")).toHaveAttribute("data-step", "reason");
  await chooseReason(page);
  await saveRealPrice(page, "100.00", { source });
  await page.getByTestId("focus-close").click();
  await expect(resume("costco")).toHaveAttribute("data-resume", "trade");
  await selectRealCompany(page, "costco");
  await page.getByTestId("market-quantity-input").fill("2");
  await page.getByTestId("market-buy").click();
  await expect(page.getByTestId("market-selected-holding")).toContainText("2.00 paper shares");
  // A deliberate second buy, then a sell, on the same screen.
  await expect(page.getByTestId("market-buy")).toBeEnabled();
  await page.getByTestId("market-buy").click();
  await expect(page.getByTestId("market-selected-holding")).toContainText("4.00 paper shares");
  await expect(page.getByTestId("market-sell")).toBeEnabled();
  await page.getByTestId("market-quantity-input").fill("1");
  await page.getByTestId("market-sell").click();
  await expect(page.getByTestId("market-selected-holding")).toContainText("3.00 paper shares");
  // From the start screen: price and outcome are one tap away for a held company.
  await page.getByTestId("focus-close").click();
  await expect(resume("costco")).toHaveAttribute("data-resume", "outcome");
  await page.getByTestId("real-company-price-costco").click();
  await expect(page.getByTestId("real-step-screen")).toHaveAttribute("data-step", "price");
  await expect(page.getByTestId("market-quote-submit")).toHaveText(/save this later price/i);
  await page.getByTestId("market-price-input").fill("90.00");
  await page.getByTestId("market-quote-submit").click();
  await page.getByTestId("real-progress-outcome").click();
  await page.getByTestId("market-explain").getByRole("button", { name: /lower than the price you paid/i }).click();
  await expect(page.getByTestId("real-outcome-celebration")).toBeVisible();
  // The celebration is about understanding: it names the reason and never celebrates a gain or loss.
  await expect(page.getByTestId("real-outcome-celebration")).toContainText(/your own reason/i);
  await expect(page.getByTestId("real-outcome-celebration")).not.toContainText(/congratulations|you (made|earned|won)|profit!/i);
  // Everything practised: the company now resumes at the paper trade desk.
  await page.getByTestId("focus-close").click();
  await expect(resume("costco")).toHaveAttribute("data-resume", "trade");
  await expect(page.getByTestId("real-company-select-costco")).toHaveText(/paper trade desk/i);
});

test("Portfolio · Paper dollars: Paper sell opens that company's own trade screen", async ({ page }) => {
  await page.goto("/try/explore/real");
  for (const [id, price] of [["apple", "200.00"], ["shopify", "100.00"]]) {
    await selectRealCompany(page, id);
    await chooseReason(page);
    await saveRealPrice(page, price, { source });
    await page.getByTestId("real-step-continue").click();
    await page.getByTestId("market-buy").click();
    await expect(page.getByTestId("market-selected-holding")).toContainText("0.25 paper shares");
  }
  await page.getByTestId("focus-close").click();
  await page.getByRole("link", { name: /portfolio · paper dollars/i }).click();
  await page.getByTestId("paper-sell-shopify").click();
  await expect(page).toHaveURL(/\/try\/explore\/real\/shopify\/trade$/);
  await expect(page.getByTestId("market-sell")).toBeEnabled();
  await page.getByTestId("market-sell").click();
  await expect(page.getByTestId("market-selected-holding")).toContainText("0.00 paper shares of SHOP");
  // Pretend credits and My Key are untouched by all of it.
  await page.getByTestId("focus-close").click();
  await page.locator('nav[aria-label="Main"]:visible').getByRole("link", { name: "Portfolio", exact: true }).click();
  await expect(page.getByTestId("portfolio-available")).toHaveText("100");
});
