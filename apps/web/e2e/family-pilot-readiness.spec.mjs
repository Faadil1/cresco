import { test, expect } from "@playwright/test";
import { PILOT, chooseReason, completeInteractiveLesson, finishOnboarding, openRealStep, selectRealCompany, waitForFamilyReady } from "./family-ready.mjs";

waitForFamilyReady(test);

// Supervised pilot readiness (re-audit of 46443f0: N1, N4, N5, N8, N9). Family Worker only.
// TEST DATA: prices are invented practice prices typed by the test, as on the facilitator's card.
// The "pilot build" tests need `npm run build:family-pilot` and FAMILY_PILOT_BUILD=1; otherwise they skip.
const tab = (page, name) => page.locator('nav[aria-label="Main"]:visible').getByRole("link", { name, exact: true });
function watch(page) {
  const external = [];
  page.on("request", request => { if (!request.url().startsWith("http://127.0.0.1:3100")) external.push(request.url()); });
  return external;
}
async function hypotheticalBuy(page, price = "200.00", shares = "0.25") {
  await chooseReason(page);
  await openRealStep(page, 2);
  await page.getByTestId("market-quote-source").selectOption("Hypothetical practice price");
  await page.getByTestId("market-price-input").fill(price);
  await page.getByTestId("market-quote-submit").click();
  await expect(page.getByTestId("market-current-quote")).toContainText(/hypothetical practice price for AAPL: \$200\.00 .*invented, not a real price/i);
  await openRealStep(page, 3);
  await page.getByTestId("market-quantity-input").fill(shares);
  await page.getByTestId("market-buy").click();
}

test("N1 (pilot build): every pilot journey runs with zero third-party requests, and no chart can be opened", async ({ page }) => {
  test.skip(!PILOT, "runs only against `npm run build:family-pilot` with FAMILY_PILOT_BUILD=1");
  test.setTimeout(120_000);
  const external = watch(page);
  // 1. Onboarding and goal
  await page.goto("/try");
  await page.getByTestId("welcome-start").click();
  await page.getByRole("radio", { name: /new bike/i }).click();
  await finishOnboarding(page);
  // 2. An interactive lesson
  await page.getByTestId("home-mission-go").click();
  await completeInteractiveLesson(page, { expectWrongFirst: true });
  await page.getByTestId("lesson-back-home").click();
  // 3. A fictional decision and a simulated approval
  await tab(page, "Explore").click();
  await page.getByRole("link", { name: "Open Neighborhood Markets" }).click();
  await page.getByTestId("practice-this").click();
  await page.getByRole("button", { name: /a bigger choice/i }).click();
  await page.getByTestId("make-choice").click();
  await page.getByTestId("to-parent").click();
  await page.getByTestId("approve-once").click();
  await page.getByTestId("hand-back").click();
  await page.getByTestId("use-approval").click();
  // 4. The real-company paper exercise with a hypothetical practice price; charts are off for every company
  await tab(page, "Explore").click();
  await page.getByTestId("explore-sections").getByRole("link", { name: "Real companies" }).click();
  for (const id of ["shopify", "microsoft", "costco", "apple"]) {
    await selectRealCompany(page, id);
    await chooseReason(page);
    await openRealStep(page, 2);
    await expect(page.getByTestId("real-chart-off-" + id)).toContainText(/charts are turned off in this supervised session/i);
    await expect(page.getByTestId("real-chart-consent-" + id)).toHaveCount(0);
  }
  await expect(page.getByTestId("market-quote-source")).toHaveValue("Hypothetical practice price");
  await hypotheticalBuy(page);
  // 4b. The outcome with a second practice price card, the same day.
  await page.getByTestId("real-step-continue").click();
  await page.getByTestId("market-price-input").fill("210.00");
  await page.getByTestId("market-quote-submit").click();
  await page.getByTestId("market-explain").getByRole("button", { name: /higher than the price you paid/i }).click();
  await expect(page.getByTestId("real-outcome-celebration")).toBeVisible();
  // 5. Parent learning
  await page.getByTestId("focus-close").click();
  await page.locator('[data-testid="switch-to-parent"]:visible, a[aria-label^="Parent"]:visible').first().click();
  await page.getByRole("navigation", { name: "Parent" }).getByRole("link", { name: "Learn" }).click();
  await page.locator('a[href="/try/learn/p-boundary"]').first().click();
  await completeInteractiveLesson(page, { expectWrongFirst: true });
  expect(external, "no request may leave 127.0.0.1 in the pilot build").toEqual([]);
});

test("pilot build: hypothetical prices only, no chart wording, no outside links anywhere a child can reach", async ({ page }) => {
  test.skip(!PILOT, "runs only against `npm run build:family-pilot` with FAMILY_PILOT_BUILD=1");
  test.setTimeout(120_000);
  const external = watch(page);
  const outsideLinks = () => page.evaluate(() => [...document.querySelectorAll("a[href]")]
    .map(a => a.href).filter(h => !h.startsWith(location.origin) && !h.startsWith("mailto:") && !h.startsWith("tel:")));
  // Real companies: the only price source is the hypothetical one, and no chart wording appears.
  await page.goto("/try/explore/real");
  await chooseReason(page);
  await openRealStep(page, 2);
  const options = await page.getByTestId("market-quote-source").locator("option").allTextContents();
  expect(options).toEqual(["Hypothetical practice price"]);
  for (const id of ["apple", "microsoft", "costco", "shopify"]) {
    await selectRealCompany(page, id);
    await chooseReason(page);
    await openRealStep(page, 1);
    await page.getByTestId("real-risks").locator("summary").click();
    await expect(page.getByTestId("real-risks").getByTestId("pilot-source-text")).toBeVisible();
    await openRealStep(page, 2);
    const text = await page.locator("main").innerText();
    expect(text, id).not.toMatch(/tradingview/i);
    expect(text, id).not.toMatch(/open the chart|where did you read it/i);
    expect(await outsideLinks(), `${id}: outside links`).toEqual([]);
  }
  await page.getByTestId("focus-close").click();
  await page.getByTestId("real-company-boundary").locator("summary").click();
  await expect(page.getByTestId("real-company-boundary")).toContainText(/no price chart and no link to outside websites/i);
  // Every Family route a child or parent can reach: no outside link, no chart wording.
  for (const path of ["/try", "/try/home", "/try/learn", "/try/learn/c-save", "/try/learn/c-research", "/try/learn/p-research",
    "/try/explore", "/try/explore/markets", "/try/decision", "/try/outcome", "/try/portfolio", "/try/portfolio/paper",
    "/try/portfolio/companies", "/try/profile", "/try/parent", "/try/parent/learn", "/try/parent/key", "/try/lab",
    ...["understand", "reason", "price", "trade", "outcome"].map(step => `/try/explore/real/costco/${step}`)]) {
    await page.goto(path);
    expect(await outsideLinks(), `${path}: outside links`).toEqual([]);
    expect(await page.locator("body").innerText(), path).not.toMatch(/tradingview/i);
  }
  // Opened "Read more" sections in lessons still contain no outside links (sources, if any, are text).
  for (const path of ["/try/learn/c-research", "/try/learn/c-scams", "/try/learn/p-digital"]) {
    await page.goto(path);
    const readMore = page.getByTestId("lesson-read-more");
    if (await readMore.count()) await readMore.locator("summary").click();
    expect(await outsideLinks(), `${path} (read more open): outside links`).toEqual([]);
  }
  expect(external).toEqual([]);
});

test("pilot build: trying to open an outside source (click, double-click, Enter, middle-click) goes nowhere and sends nothing", async ({ page, context }) => {
  test.skip(!PILOT, "runs only against `npm run build:family-pilot` with FAMILY_PILOT_BUILD=1");
  const external = watch(page);
  const popups = [];
  context.on("page", p => popups.push(p.url()));
  const attempt = async (locator, where) => {
    await expect(locator, where).toBeVisible();
    expect(await locator.evaluate(el => el.closest("a") === null && !el.hasAttribute("href") && !el.hasAttribute("onclick")), `${where}: not a link`).toBe(true);
    const before = page.url();
    await locator.click();
    await locator.dblclick();
    await locator.click({ button: "middle" });
    await locator.click({ modifiers: ["Control"] });
    await locator.focus().catch(() => {});
    await page.keyboard.press("Enter");
    await page.waitForTimeout(300);
    expect(page.url(), `${where}: stayed on the page`).toBe(before);
  };
  await page.goto("/try/explore/real");
  for (const id of ["apple", "costco"]) {
    await selectRealCompany(page, id);
    await attempt(page.getByTestId("real-sec-" + id).getByTestId("pilot-source-text"), `${id} SEC filings`);
    await page.getByTestId("real-risks").locator("summary").click();
    await attempt(page.getByTestId("real-risks").getByTestId("pilot-source-text"), `${id} investor relations`);
  }
  await page.goto("/try/lab");
  await page.getByRole("navigation", { name: "Child demo navigation" }).getByRole("button", { name: "Learn", exact: true }).click();
  await page.getByRole("button", { name: /lesson 4.*what is a stock/i }).click();
  await attempt(page.getByTestId("pilot-source-text").filter({ hasText: /Investor.gov/i }).first(), "lesson source");
  expect(popups, "no window or tab opened").toEqual([]);
  expect(external, "no request left 127.0.0.1").toEqual([]);
});

test("normal build keeps the opt-in chart, the full source list and outside links", async ({ page }) => {
  test.skip(PILOT, "normal Family build only");
  await page.goto("/try/explore/real");
  await chooseReason(page);
  await openRealStep(page, 2);
  const options = await page.getByTestId("market-quote-source").locator("option").allTextContents();
  expect(options).toEqual(["TradingView", "Exchange website", "Other public source", "Hypothetical practice price"]);
  await expect(page.getByTestId("real-chart-consent-apple")).toBeVisible();
  // The normal build explains where a real price could be found; the pilot build never does.
  await expect(page.getByTestId("real-price-where")).toContainText(/exchange's website, in financial news, or on a price chart/i);
  await openRealStep(page, 1);
  await page.getByTestId("real-risks").locator("summary").click();
  await expect(page.getByTestId("real-risks").locator('a[target="_blank"]')).toHaveCount(1);
});

test("N4: a hypothetical practice price is labelled as invented on the quote, the desk activity, the holding and the history", async ({ page }) => {
  await page.goto("/try/explore/real");
  await hypotheticalBuy(page);
  await openRealStep(page, 3);
  await expect(page.getByTestId("market-desk-activity")).toContainText(/hypothetical practice price/i);
  await page.getByTestId("focus-close").click();
  await tab(page, "Portfolio").click();
  await page.getByTestId("portfolio-sections").getByRole("link", { name: "Paper dollars" }).click();
  await expect(page.getByTestId("paper-price-source-apple")).toContainText(/hypothetical practice price \$200\.00 .*invented, not a real price/i);
  await expect(page.getByTestId("paper-history")).toContainText(/hypothetical practice price/i);
  await expect(page.getByTestId("paper-rounding-note")).toContainText(/rounded to the cent/i); // N8
});

test("N5: the restart dialog takes focus, keeps Tab inside, closes on Escape and returns focus", async ({ page }) => {
  await page.goto("/try/explore/real");
  await hypotheticalBuy(page);
  await page.getByTestId("focus-close").click(); // the restart is on the start screen, for the whole paper book
  const restart = page.getByTestId("market-reset");
  await restart.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("alertdialog")).toBeVisible();
  await expect(page.getByTestId("market-reset-cancel")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByTestId("market-reset-confirm")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByTestId("market-reset-cancel")).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(page.getByTestId("market-reset-confirm")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("alertdialog")).toHaveCount(0);
  await expect(restart).toBeFocused();
  await expect(page.getByTestId("market-cash")).toContainText("$950.00"); // nothing was reset
  // Keyboard confirm resets and returns focus too.
  await page.keyboard.press("Enter");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("market-cash")).toContainText("$1,000.00");
  await expect(restart).toBeFocused();
});

test("N9: held Enter, rapid clicks and keyboard activation each make one trade; a later deliberate trade still works", async ({ page }) => {
  await page.goto("/try/explore/real");
  await chooseReason(page);
  await openRealStep(page, 2);
  await page.getByTestId("market-quote-source").selectOption("Hypothetical practice price");
  await page.getByTestId("market-price-input").fill("100.00");
  await page.getByTestId("market-quote-submit").click();
  await openRealStep(page, 3);
  await page.getByTestId("market-quantity-input").fill("1");
  const buy = page.getByTestId("market-buy");
  const holding = page.getByTestId("market-selected-holding");
  // Held Enter: the first keydown trades, the auto-repeats do not.
  await buy.focus();
  await page.keyboard.down("Enter");
  for (let i = 0; i < 8; i++) await page.keyboard.down("Enter");
  await page.keyboard.up("Enter");
  await expect(holding).toHaveText(/you hold 1\.00 paper shares/i);
  // Rapid clicks (four in a burst).
  await openRealStep(page, 3);
  await expect(buy).toBeEnabled();
  await buy.click({ clickCount: 4, delay: 20 });
  await expect(holding).toHaveText(/you hold 2\.00 paper shares/i);
  // Space activation, then a deliberate later click.
  await openRealStep(page, 3);
  await expect(buy).toBeEnabled();
  await buy.focus();
  await page.keyboard.press(" ");
  await expect(holding).toHaveText(/you hold 3\.00 paper shares/i);
  await openRealStep(page, 3);
  await expect(buy).toBeEnabled();
  await buy.click();
  await expect(holding).toHaveText(/you hold 4\.00 paper shares/i);
  await expect(page.getByTestId("market-desk-position")).toContainText("Cash left: $600.00");
});
