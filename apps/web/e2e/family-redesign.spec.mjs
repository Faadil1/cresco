import { test, expect } from "@playwright/test";
import { PILOT, chooseReason, openRealStep, selectRealCompany, waitForFamilyReady } from "./family-ready.mjs";

waitForFamilyReady(test);

// Acceptance checks for the 2026-11-16 Family redesign (issue #126, audit
// docs/family/FAMILY_PRODUCT_REVIEW_CLAUDE_20261116.md section 4). Runs against
// the locally built public Family artifact; no API, wallet or deploy.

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
const tab = (page, name) => page.locator('nav[aria-label="Main"]:visible').getByRole("link", { name, exact: true });
const noHorizontalScroll = async page => expect(await page.evaluate(() =>
  document.documentElement.scrollWidth > document.documentElement.clientWidth + 1)).toBe(false);

test("A1: the public landing and the classic lab render (they returned HTTP 500 at the baseline)", async ({ page, request }) => {
  for (const path of ["/", "/try/lab", "/try/explore/real", "/try/portfolio/paper", "/try/portfolio/companies"]) {
    expect((await request.get(path)).status(), path).toBe(200);
  }
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: /your child takes the lead/i })).toBeVisible();
  await expect(page.getByRole("link", { name: /try cresco - no sign-in/i })).toBeInViewport();
  await page.goto("/try/lab");
  await expect(page.getByTestId("family-public-studio")).toBeVisible();
  await expect(page.getByRole("link", { name: /back to the cresco family app/i })).toBeVisible();
});

test("A2: Home shows the next step, the learning loop and the wallet, and the loop fills in as real things happen", async ({ page }) => {
  const net = watch(page);
  await page.goto("/try/home");
  await expect(page.getByTestId("home-mission-go")).toBeInViewport();
  await expect(page.getByTestId("journey-track")).toBeInViewport();
  await expect(page.getByTestId("journey-track")).toHaveAttribute("data-done", "0");
  await expect(page.getByTestId("journey-track").locator('[aria-current="step"]')).toHaveAttribute("data-step", "goal");
  await expect(page.getByTestId("home-key")).toContainText("15 credits");
  await noHorizontalScroll(page);

  // Choose a goal through the real onboarding; the loop marks Goal done and moves on.
  await page.getByTestId("home-mission-go").click();
  await page.getByRole("radio", { name: /new bike/i }).click();
  await page.getByRole("navigation", { name: "Previous and next chapter" }).getByRole("link", { name: "Next" }).click();
  await page.getByRole("navigation", { name: "Previous and next chapter" }).getByRole("link", { name: "Skip for now" }).click();
  await page.getByRole("navigation", { name: "Previous and next chapter" }).getByRole("link", { name: "Open my Home" }).click();
  await expect(page.getByTestId("journey-track")).toHaveAttribute("data-done", "1");
  await expect(page.getByTestId("journey-track").locator('[data-step="goal"]')).toHaveAttribute("data-done", "true");
  await expect(page.getByTestId("journey-track").locator('[aria-current="step"]')).toHaveAttribute("data-step", "learn");
  await expect(page.getByRole("heading", { level: 1 })).toContainText(/on the trail to your new bike/i);

  // Wallet: setting aside moves credits from free to saved, visibly.
  await page.getByTestId("home-save").click();
  await expect(page.getByTestId("home-goal-saved")).toHaveText("20/60");
  await expect(page.getByTestId("home-credit-bar")).toHaveAttribute("aria-label", /20 saved.*80 free/);
  expect(net.writes).toEqual([]);
  expect(net.external).toEqual([]);
});

test("A5/A6: every main page carries exactly one reality tag, and the two worlds never share a page", async ({ page }) => {
  const expectations = [
    ["/try/home", "pretend"], ["/try/explore", "pretend"], ["/try/explore/markets", "pretend"],
    ["/try/portfolio", "pretend"], ["/try/explore/real", "real"], ["/try/portfolio/paper", "real"],
  ];
  for (const [path, kind] of expectations) {
    await page.goto(path);
    await expect(page.locator("[data-reality]"), path).toHaveCount(1);
    await expect(page.locator("[data-reality]"), path).toHaveAttribute("data-reality", kind);
  }
  // The old disclaimer paragraph and the link to the lab are gone from the shared footer.
  await page.goto("/try/home");
  await expect(page.getByTestId("family-footer")).not.toContainText(/legacy|experiment/i);
  await expect(page.getByTestId("family-footer").getByRole("link", { name: "How Cresco works" })).toHaveAttribute("href", "/try/profile#how-it-works");
});

test("A3/A7: real-company journey: business, source and date, opt-in chart, paper trade, explain the result", async ({ page }) => {
  const net = watch(page);
  await page.route("https://s3.tradingview.com/**", route =>
    route.fulfill({ status: 200, contentType: "application/javascript", body: "/* isolated */" }));
  await page.goto("/try/explore/real");
  await selectRealCompany(page, "costco");
  await expect(page.getByTestId("real-step-screen")).toContainText(/costco · step 1 of 5/i);
  await expect(page.getByRole("heading", { level: 1, name: /meet the company/i })).toBeVisible();
  await chooseReason(page);
  // Official figures keep their period, form, filing date and currency.
  await openRealStep(page, 1);
  await expect(page.getByTestId("real-sec-costco")).toContainText(/fiscal period ending \d{4}-\d{2}-\d{2} · 10-K filed \d{4}-\d{2}-\d{2} · USD/);
  // Investor-relations links are no longer the first thing on the page; they sit inside step 1.
  await expect(page.getByRole("link", { name: /investor relations/i })).toBeHidden();
  await page.getByTestId("real-risks").locator("summary").click();
  if (PILOT) {
    // Pilot build: the company's own site is named, not linked.
    await expect(page.getByTestId("real-risks").getByRole("link")).toHaveCount(0);
    await expect(page.getByTestId("real-risks").getByTestId("pilot-source-text")).toContainText(/costco investor relations \(not opened in this supervised session\)/i);
  } else {
    await expect(page.getByRole("link", { name: /costco investor relations \(opens outside cresco\)/i })).toBeVisible();
  }
  expect(net.external, "nothing third-party before the chart is requested").toEqual([]);

  await openRealStep(page, 2);
  if (PILOT) {
    await expect(page.getByTestId("real-chart-off-costco")).toContainText("Charts are turned off in this supervised session");
    await expect(page.getByTestId("real-chart-consent-costco")).toHaveCount(0);
  } else {
    await page.getByTestId("real-chart-consent-costco").click();
    await expect(page.getByTestId("real-chart-widget-costco")).toBeVisible();
  }
  await openRealStep(page, 2);
  await page.getByTestId("market-price-input").fill("100.00");
  await page.getByTestId("market-quote-submit").click();
  await openRealStep(page, 3);
  await page.getByTestId("market-quantity-input").fill("1");
  await page.getByTestId("market-buy").click();
  await expect(page.getByTestId("market-action-feedback")).toContainText(/no real order/i);
  await openRealStep(page, 4);
  await expect(page.getByTestId("market-explain-wait")).toBeVisible();

  await openRealStep(page, 2);
  await page.getByTestId("market-price-input").fill("110.00");
  await page.getByTestId("market-quote-submit").click();
  await openRealStep(page, 4);
  await expect(page.getByTestId("market-explain")).toContainText(/up \$10\.00/);
  await page.getByTestId("market-explain").getByRole("button", { name: /higher than the price you paid/i }).click();
  await expect(page.getByTestId("market-explain-feedback")).toContainText(/paper gain/i);

  // Separate books: pretend credits untouched.
  await page.getByTestId("focus-close").click();
  await tab(page, "Portfolio").click();
  await expect(page.getByTestId("portfolio-available")).toHaveText("100");
  await noHorizontalScroll(page);
  expect(net.writes).toEqual([]);
  if (PILOT) expect(net.external, "pilot build: nothing third-party at all").toEqual([]);
  else expect(net.external.every(url => url.startsWith("https://s3.tradingview.com/"))).toBe(true);
});

test("A8: Parent journey: what needs you first, the same loop, a dated activity list, and a request decided once", async ({ page }) => {
  // A hard load resets the in-memory story, so the whole journey stays in-app.
  await page.goto("/try/explore/markets");
  // Meet needs a meaningful interaction, not just opening the page.
  await page.locator('nav[aria-label="Main"]:visible').getByRole("link", { name: "Home", exact: true }).click();
  await expect(page.getByTestId("journey-track").locator('[data-step="explore"]')).toHaveAttribute("data-done", "false");
  await page.goBack();
  await expect(page).toHaveURL(/\/try\/explore\/markets$/);
  await page.getByRole("button", { name: /compare food, wages and delivery costs with sales/i }).click();
  await page.getByTestId("practice-this").click();
  await page.getByRole("button", { name: /a bigger choice \(25\)/i }).click();
  await page.getByLabel(/it fits what i am saving for/i).check();
  await page.getByTestId("make-choice").click();
  await page.getByTestId("to-parent").click();
  await page.getByRole("navigation", { name: "Parent" }).getByRole("link", { name: "Overview" }).click();

  const grid = page.getByTestId("parent-overview-grid");
  await expect(grid.locator(":scope > *").first()).toContainText(/1 request waiting for you/i);
  await expect(page.getByTestId("parent-journey")).toBeVisible();
  await expect(page.getByTestId("parent-journey").locator('[data-step="explore"]')).toHaveAttribute("data-done", "true");
  await expect(page.getByTestId("parent-activity")).toContainText(/asked for 25 credits of neighborhood markets: waiting for you/i);
  await expect(page.getByTestId("parent-activity")).toContainText(/fits what i am saving for/i);
  await page.getByTestId("open-request").click();
  await expect(page.getByTestId("request-detail")).not.toContainText(/nonce/i);
  await page.getByTestId("approve-once").click();
  await page.getByRole("navigation", { name: "Parent" }).getByRole("link", { name: "Overview" }).click();
  await expect(page.getByTestId("parent-activity")).toContainText(/you said yes once/i);
  await expect(page.getByTestId("parent-no-pending")).toBeVisible();
});

test("A10: keyboard users reach the main action and the switches, with visible state", async ({ page }) => {
  await page.goto("/try/explore");
  const realSwitch = page.getByTestId("explore-sections").getByRole("link", { name: "Real companies" });
  await expect(page.getByTestId("explore-sections").getByRole("link", { name: "Story companies" })).toHaveAttribute("aria-current", "page");
  await realSwitch.focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/try\/explore\/real$/);
  await page.getByTestId("real-company-select-shopify").focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/try\/explore\/real\/shopify\/understand$/);
  // Continue, the reason and the price are all reachable without a pointer.
  await page.getByTestId("real-step-continue").focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/shopify\/reason$/);
  await page.getByTestId("real-reason").getByRole("button").first().focus();
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("real-reason").getByRole("button").first()).toHaveAttribute("aria-pressed", "true");
  await page.getByTestId("real-step-continue").focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/shopify\/price$/);
  await page.getByTestId("market-price-input").focus();
  await page.keyboard.type("50.00");
  await page.keyboard.press("Tab");
  await expect(page.getByTestId("market-quote-date")).toBeFocused();
  // The current step is named for assistive technology.
  await expect(page.getByTestId("real-progress-price")).toHaveAttribute("aria-current", "step");
});

test("A3: the real-company journey guides one screen at a time and resumes where the Child left off", async ({ page }) => {
  await page.goto("/try/explore/real");
  await selectRealCompany(page, "apple");
  const path = page.getByTestId("real-journey");
  await expect(path.locator("[aria-current=step]")).toContainText(/understand/i);
  await expect(page.getByTestId("market-price-input")).toHaveCount(0); // one objective per screen
  await expect(page.getByTestId("real-step-nav")).toBeInViewport();
  // Step 2 asks why; Continue waits for it and says so.
  await page.getByTestId("real-step-continue").click();
  await expect(page.getByTestId("real-step-continue")).toBeDisabled();
  await expect(page.getByTestId("real-step-continue-why")).toBeVisible();
  await chooseReason(page);
  await page.getByTestId("real-step-continue").click();
  await expect(path.locator("[aria-current=step]")).toContainText(/price|3/i);
  await expect(page.getByTestId(PILOT ? "real-chart-off-apple" : "real-chart-consent-apple")).toBeVisible();
  if (!PILOT) await page.getByTestId("market-quote-source").selectOption("Hypothetical practice price");
  await page.getByTestId("market-price-input").fill("200.00");
  await page.getByTestId("market-quote-submit").click();
  await page.getByTestId("real-step-continue").click();
  // The trade screen repeats the saved price, so nothing needs to be remembered between screens.
  await expect(page.getByTestId("market-desk-price")).toContainText("$200.00");
  await page.getByTestId("market-quantity-input").fill("1");
  await page.getByTestId("market-buy").click();
  await expect(page.getByTestId("market-action-feedback")).toContainText(/no real order/i);
  await page.getByTestId("real-step-continue").click();
  await expect(page.getByTestId("market-explain-wait")).toBeVisible();
  // Browser Back and Forward move between the steps and keep everything.
  await page.goBack();
  await expect(page.getByTestId("real-step-screen")).toHaveAttribute("data-step", "trade");
  await expect(page.getByTestId("market-selected-holding")).toContainText("1.00 paper shares");
  await page.goForward();
  await expect(page.getByTestId("real-step-screen")).toHaveAttribute("data-step", "outcome");
  // Back on the start screen: Apple shows the holding and resumes at the outcome; Costco starts at step 1.
  await page.getByTestId("focus-close").click();
  await expect(page.getByTestId("real-company-status-apple")).toContainText(/you hold 1\.00 paper shares/i);
  await expect(page.getByTestId("real-company-apple")).toHaveAttribute("data-resume", "outcome");
  await expect(page.getByTestId("real-company-price-apple")).toBeVisible();
  await page.getByTestId("real-company-select-costco").click();
  await expect(page.getByTestId("real-step-screen")).toHaveAttribute("data-step", "understand");
  expect(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1)).toBe(false);
});
