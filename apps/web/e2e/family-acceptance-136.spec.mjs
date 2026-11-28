import { test, expect } from "@playwright/test";
import { completeInteractiveLesson, openRealStep, waitForFamilyReady } from "./family-ready.mjs";

waitForFamilyReady(test);

// Issue #136: finished Real companies, seven interactive Parent lessons and
// harmonised secondary screens. Family Worker only.
// TEST DATA: 250.00 and 260.00 below are synthetic inputs typed by the test as
// user-entered reference prices, not prices for any company, never shipped.
const tab = (page, name) => page.locator('nav[aria-label="Main"]:visible').getByRole("link", { name, exact: true });
const parentNav = (page, name) => page.getByRole("navigation", { name: "Parent" }).getByRole("link", { name });
const chapter = (page, name) => page.getByRole("navigation", { name: "Previous and next chapter" }).getByRole("link", { name }).click();
function watch(page) {
  const external = [], writes = [];
  page.on("request", request => {
    const url = request.url();
    if (!url.startsWith("http://127.0.0.1:3100")) external.push(url);
    if (url.includes("/api/") || !["GET", "HEAD"].includes(request.method())) writes.push(`${request.method()} ${url}`);
  });
  return { external, writes };
}

const PARENT_LESSONS = ["p-basics", "p-key", "p-risk", "p-boundary", "p-together", "p-digital", "p-research"];

test("all seven Parent lessons are interactive, explain wrong answers, complete once and change nothing else", async ({ page }) => {
  test.setTimeout(150_000);
  const net = watch(page);
  // A pending request exists first, so we can prove lessons never touch it.
  await page.goto("/try");
  await page.getByTestId("welcome-start").click();
  await page.getByRole("radio", { name: /new bike/i }).click();
  await chapter(page, "Next"); await chapter(page, /next|skip/i); await chapter(page, "Open my Home");
  await tab(page, "Explore").click();
  await page.getByRole("link", { name: "Open Neighborhood Markets" }).click();
  await page.getByTestId("practice-this").click();
  await page.getByRole("button", { name: /a bigger choice/i }).click();
  await page.getByTestId("make-choice").click();
  await page.getByTestId("to-parent").click();
  await parentNav(page, "Overview").click();
  await expect(page.getByTestId("parent-pending")).toContainText(/1 request waiting/i);
  await parentNav(page, "Learn").click();
  for (const [i, id] of PARENT_LESSONS.entries()) {
    await page.locator(`a[href="/try/learn/${id}"]`).first().click();
    await expect(page.getByTestId("lesson-interactive")).toBeVisible();
    await expect(page.getByText(/parent lesson \d+ · \d+ min · interactive/i)).toBeVisible();
    await expect(page.getByText(/nothing in this lesson changes your Key, a request or your child's progress/i).first()).toBeVisible();
    await completeInteractiveLesson(page, { expectWrongFirst: true });
    await expect(page.getByTestId("lesson-done")).toBeVisible();
    await page.getByRole("link", { name: "Back to the Parent" }).click();
    await expect(page.getByText(new RegExp(`${i + 1} of 7 Parent lessons done`, "i"))).toBeVisible();
    await parentNav(page, "Learn").click();
  }
  // Nothing else moved: the request is still waiting, the Key is unchanged, the Child has no lessons, both books untouched.
  await parentNav(page, "Overview").click();
  await expect(page.getByTestId("parent-pending")).toContainText(/1 request waiting/i);
  await expect(page.getByText(/your child decides alone up to 15 credits/i)).toBeVisible();
  await expect(page.getByText("0 of 17 lessons")).toBeVisible();
  await page.getByTestId("switch-to-child").click();
  await tab(page, "Portfolio").click();
  await expect(page.getByTestId("portfolio-available")).toHaveText("100");
  await page.getByTestId("portfolio-sections").getByRole("link", { name: "Paper dollars" }).click();
  await expect(page.getByTestId("paper-cash")).toHaveText("$1,000.00");
  expect(net.writes).toEqual([]);
  expect(net.external).toEqual([]);
});

test("Real companies: out of order with Shopify, one reason prompt at a time, the desk shows the position, sells and explains", async ({ page }) => {
  const net = watch(page);
  await page.goto("/try/explore/real");
  await page.getByTestId("real-company-select-shopify").click();
  // Price first (test data), then the quantity: the reason is asked at the trade, and only there.
  await openRealStep(page, 2);
  await page.getByTestId("market-price-input").fill("abc");
  await expect(page.getByTestId("market-price-error")).toBeVisible();
  await expect(page.getByTestId("market-quote-submit")).toBeDisabled();
  await page.getByTestId("market-price-input").fill("250.00");
  await page.getByTestId("market-quote-submit").click();
  await openRealStep(page, 3);
  await page.getByTestId("market-quantity-input").fill("0.40");
  const need = page.getByTestId("market-need-reason");
  await expect(need).toContainText(/why would you choose shopify/i);
  await expect(need.getByRole("button", { name: /shops/i }).first()).toBeVisible();
  await expect(page.getByTestId("market-buy")).toBeDisabled();
  // Step 1 no longer shows a second copy of the choices (one visible prompt).
  await openRealStep(page, 1);
  await expect(page.getByTestId("real-reason-at-trade")).toBeVisible();
  await expect(page.getByTestId("real-reason").getByRole("button", { name: /shops/i })).toHaveCount(0);
  await openRealStep(page, 3);
  await need.getByRole("button", { name: /many shops/i }).click();
  await expect(page.getByTestId("market-quantity-input")).toHaveValue("0.40");
  await page.getByTestId("market-buy").click();
  await expect(page.getByTestId("market-cash")).toContainText("$900.00");
  // The desk shows the position and the latest activity without leaving the page.
  await expect(page.getByTestId("market-desk-position")).toContainText(/you hold 0\.40 paper shares of SHOP/i);
  await expect(page.getByTestId("market-desk-position")).toContainText(/cost \$100\.00 · value \$100\.00/i);
  await expect(page.getByTestId("market-desk-activity")).toContainText(/paper buy · 0\.40 at \$250\.00/i);
  // A newer (later-dated) price moves the paper value, and the child explains it.
  await openRealStep(page, 2);
  const later = new Date(Date.now() + 0).toISOString().slice(0, 10);
  await page.getByTestId("market-quote-date").fill(later);
  await page.getByTestId("market-price-input").fill("260.00");
  await page.getByTestId("market-quote-submit").click();
  await expect(page.getByTestId("market-desk-position")).toContainText(/\+\$4\.00 on paper/);
  await openRealStep(page, 4);
  await page.getByTestId("market-explain").getByRole("button", { name: /higher than the price you paid/i }).click();
  await expect(page.getByTestId("market-explain-feedback")).toContainText(/prices can fall again/i);
  // Sell part of it: cash and activity update, the pretend book does not.
  await openRealStep(page, 3);
  await page.getByTestId("market-quantity-input").fill("0.20");
  await page.getByTestId("market-sell").click();
  await expect(page.getByTestId("market-desk-position")).toContainText(/you hold 0\.20 paper shares of SHOP/i);
  await expect(page.getByTestId("market-desk-activity")).toContainText(/paper sell · 0\.20 at \$260\.00/i);
  await tab(page, "Portfolio").click();
  await expect(page.getByTestId("portfolio-available")).toHaveText("100");
  expect(net.writes).toEqual([]);
  expect(net.external, "no third-party request without chart consent").toEqual([]);
});

test("desktop onboarding keeps Back and Next right under the choices", async ({ page }, testInfo) => {
  test.skip(/webkit|iphone/.test(testInfo.project.name), "phones pin the buttons on purpose");
  await page.goto("/try/goal");
  await page.getByRole("radio", { name: /new bike/i }).click();
  await expect(page.getByTestId("goal-result")).toBeVisible();
  const panel = await page.getByTestId("goal-scene-dream").locator(".cresco-editorial-panel").boundingBox();
  const next = await page.getByRole("navigation", { name: "Previous and next chapter" }).boundingBox();
  expect(next.y - (panel.y + panel.height), "gap between the choices and the buttons").toBeLessThan(64);
  await expect(page.getByRole("navigation", { name: "Previous and next chapter" })).toBeInViewport();
});

test("secondary screens share the identity: one h1, named images, no overflow", async ({ page }) => {
  for (const path of ["/try/profile", "/try/explore/markets", "/try/decision", "/try/outcome", "/try/parent/key", "/try/parent/request", "/try/learn/p-boundary", "/try/goal", "/try/goal/ready"]) {
    await page.goto(path);
    await expect(page.locator("h1"), path).toHaveCount(1);
    expect(await page.locator('svg[role="img"]:not([aria-label]):not([aria-labelledby])').count(), path).toBe(0);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, `${path} horizontal overflow`).toBeLessThanOrEqual(1);
  }
});
