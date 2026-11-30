import { test, expect } from "@playwright/test";
import { chooseReason, completeInteractiveLesson, finishOnboarding, openRealStep, waitForFamilyReady } from "./family-ready.mjs";

waitForFamilyReady(test);

// Issue #135 round 3: the illustrated identity across every screen keeps the
// product's behaviour and safeguards. Family Worker only.
// TEST DATA: 100.00 below is a synthetic input typed by the test, not a price
// for any company, and it is never shipped or shown outside this test run.
const TEST_PRICE = "100.00";
const tab = (page, name) => page.locator('nav[aria-label="Main"]:visible').getByRole("link", { name, exact: true });
function watch(page) {
  const external = [];
  const writes = [];
  page.on("request", request => {
    const url = request.url();
    if (!url.startsWith("http://127.0.0.1:3100")) external.push(url);
    if (url.includes("/api/") || !["GET", "HEAD"].includes(request.method())) writes.push(`${request.method()} ${url}`);
  });
  return { external, writes };
}
async function onboardBike(page) {
  await page.goto("/try");
  await page.getByTestId("welcome-start").click();
  await page.getByRole("radio", { name: /new bike/i }).click();
  await finishOnboarding(page);
}

test("Learn explains a personalised next lesson that sits in another chapter, and shows it on the trail", async ({ page }) => {
  await onboardBike(page);
  await page.getByTestId("home-mission-go").click();
  await completeInteractiveLesson(page, { expectWrongFirst: false });
  await page.getByTestId("lesson-back-home").click();
  await tab(page, "Learn").click();
  const why = page.getByTestId("learn-next-why");
  await expect(why).toBeVisible();
  const chapterNumber = Number((await why.innerText()).match(/Chapter (\d)/)[1]);
  expect(chapterNumber).toBeGreaterThan(1);
  await expect(why).toContainText(/even though earlier chapters still have open lessons/i);
  // The chapter that holds it says so, and exactly one chapter does.
  await expect(page.getByTestId("learn-chapters").getByText("Your next stop is here")).toHaveCount(1);
  const target = await why.getByRole("link", { name: "Show it on the trail" }).getAttribute("href");
  await why.getByRole("link", { name: "Show it on the trail" }).click();
  await expect(page.locator(target)).toBeInViewport();
  await expect(page.locator(target).locator("[aria-current=step]")).toHaveCount(1);
  // Every stop stays open: 17 real links.
  await expect(page.getByTestId("learn-chapters").getByRole("listitem")).toHaveCount(17);
});

test("desktop lessons keep the navigation right under the activity", async ({ page }, testInfo) => {
  test.skip(/webkit|iphone/.test(testInfo.project.name), "phones pin the buttons to the bottom on purpose");
  await page.goto("/try/learn/c-budget");
  const article = page.getByTestId("lesson-interactive").locator("article").first();
  const nav = page.getByTestId("lesson-nav");
  const a = await article.boundingBox();
  const n = await nav.boundingBox();
  expect(n.y - (a.y + a.height), "gap between the activity and its buttons").toBeLessThanOrEqual(24);
  await expect(nav.getByRole("button", { name: /next idea|quick check/i })).toBeInViewport();
});

test("real companies: a visible path from understanding to a paper trade, with both books kept apart", async ({ page }) => {
  const net = watch(page);
  await page.goto("/try/explore/real");
  await page.getByTestId("real-company-select-apple").click();
  // Five steps, one screen each; you start on step 1 and the rest are locked.
  const path = page.getByTestId("real-journey");
  await expect(path.getByRole("listitem")).toHaveCount(5);
  await expect(path.locator("[aria-current=step]")).toContainText(/understand/i);
  await expect(path.locator("li[data-unlocked=true]")).toHaveCount(1);
  await page.getByTestId("real-step-continue").click();
  await expect(path.locator("[aria-current=step]")).toContainText(/your reason/i);
  await expect(path.locator("li[data-step=understand]")).toHaveAttribute("data-done", "true");
  // Choosing a reason never trades; it marks the step done and opens the price.
  await chooseReason(page);
  await expect(path.locator("li[data-step=reason]")).toHaveAttribute("data-done", "true");
  await expect(path.locator("li[data-step=price]")).toHaveAttribute("data-unlocked", "true");
  await openRealStep(page, 2);
  await page.getByTestId("market-price-input").fill(TEST_PRICE);
  await page.getByTestId("market-quote-submit").click();
  await expect(path.locator("li[data-step=price]")).toHaveAttribute("data-done", "true");
  await openRealStep(page, 3);
  await page.getByTestId("market-quantity-input").fill("0.25");
  await page.getByTestId("market-buy").click();
  await expect(path.locator("li[data-step=trade]")).toHaveAttribute("data-done", "true");
  await expect(path.locator("li[data-step=outcome]")).toHaveAttribute("data-unlocked", "true");
  await page.getByTestId("focus-close").click();
  // Paper book: total = cash + holdings, and the allocation names both parts.
  await tab(page, "Portfolio").click();
  await expect(page.getByTestId("portfolio-available")).toHaveText("100");
  // The pretend book never shows dollar amounts.
  for (const id of ["portfolio-summary", "portfolio-activity"]) await expect(page.getByTestId(id)).not.toContainText("$");
  await page.getByTestId("portfolio-sections").getByRole("link", { name: "Paper dollars" }).click();
  await expect(page.getByTestId("paper-cash")).toHaveText("$975.00");
  await expect(page.getByTestId("paper-equity")).toHaveText("$1,000.00");
  await expect(page.getByTestId("paper-return")).toHaveText("$0.00");
  await expect(page.getByRole("img", { name: /paper allocation by value: imaginary cash \$975\.00, apple \(paper\) \$25\.00/i })).toBeVisible();
  // Shares add up to exactly 100%: 97.5% cash and 2.5% Apple, not rounded to 98% + 3%.
  await expect(page.getByText("$975.00 · 97.5%")).toBeVisible();
  await expect(page.getByText("$25.00 · 2.5%")).toBeVisible();
  await expect(page.getByTestId("paper-history")).toContainText(/paper buy: 0\.25 AAPL at \$100\.00/i);
  await expect(page.getByTestId("paper-history")).toContainText(/simulation, no real order/i);
  await expect(page.getByTestId("paper-portfolio-screen")).not.toContainText(/pretend credits free/i);
  expect(net.writes).toEqual([]);
  expect(net.external).toEqual([]);
});

test("Parent overview leads with what needs the Parent, says it is simulated, and keeps the Key one tap away", async ({ page }) => {
  await onboardBike(page);
  await tab(page, "Explore").click();
  await page.getByRole("link", { name: "Open Neighborhood Markets" }).click();
  await page.getByTestId("practice-this").click();
  await page.getByRole("button", { name: /a bigger choice/i }).click();
  await page.getByTestId("make-choice").click();
  await page.getByTestId("to-parent").click();
  await page.getByRole("navigation", { name: "Parent" }).getByRole("link", { name: "Overview" }).click();
  const grid = page.getByTestId("parent-overview-grid");
  await expect(grid.locator(":scope > *").first()).toContainText(/1 request waiting for you/i);
  await expect(page.getByText(/simulated in this one browser/i)).toBeVisible();
  await expect(grid.getByRole("link", { name: /my key, permissions and limits/i })).toBeVisible();
  await expect(page.getByTestId("parent-tip")).toContainText(/new bike/i);
  // The Parent still decides exactly one request, once.
  await page.getByTestId("open-request").click();
  await page.getByTestId("approve-once").click();
  await page.getByRole("navigation", { name: "Parent" }).getByRole("link", { name: "Overview" }).click();
  await expect(page.getByTestId("parent-no-pending")).toBeVisible();
});

test("illustrations are decorative: banners keep a single h1 and no image without a name", async ({ page }) => {
  for (const path of ["/try", "/try/explore", "/try/explore/real", "/try/portfolio", "/try/portfolio/paper", "/try/parent", "/try/parent/learn"]) {
    await page.goto(path);
    await expect(page.locator("h1"), path).toHaveCount(1);
    const unnamed = await page.locator('svg[role="img"]:not([aria-label]):not([aria-labelledby])').count();
    expect(unnamed, `${path}: every svg with role=img has a name`).toBe(0);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, `${path} horizontal overflow`).toBeLessThanOrEqual(1);
  }
});
