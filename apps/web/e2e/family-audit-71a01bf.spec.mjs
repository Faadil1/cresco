import { test, expect } from "@playwright/test";
import { chooseReason, openRealStep, waitForFamilyReady } from "./family-ready.mjs";

waitForFamilyReady(test);

// Regressions for the independent audit of 71a01bf (verdict FIX_BEFORE_PILOT). Family Worker only.
// TEST DATA: every price below is a synthetic input typed by the test as a user-entered reference,
// not a price for any company, and never shipped.
const tab = (page, name) => page.locator('nav[aria-label="Main"]:visible').getByRole("link", { name, exact: true });
const localDate = days => {
  const d = new Date(Date.now() - days * 864e5);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
async function savePrice(page, price, date) {
  await openRealStep(page, 2);
  if (date) await page.getByTestId("market-quote-date").fill(date);
  await page.getByTestId("market-price-input").fill(price);
  await page.getByTestId("market-quote-submit").click();
}

test("F2: a double-click on Paper buy or Paper sell makes exactly one trade; a later deliberate click makes another", async ({ page }) => {
  await page.goto("/try/explore/real");
  await chooseReason(page);
  await savePrice(page, "200.00");
  await openRealStep(page, 3);
  await page.getByTestId("market-quantity-input").fill("0.25");
  await page.getByTestId("market-buy").dblclick();
  await expect(page.getByTestId("market-selected-holding")).toHaveText(/you hold 0\.25 paper shares of AAPL/i);
  await expect(page.getByTestId("market-desk-position")).toContainText("Cash left: $950.00");
  await openRealStep(page, 3); // phones move on to "Explain" after a trade
  await expect(page.getByTestId("market-desk-activity").getByRole("listitem")).toHaveCount(1);
  // A deliberate second identical buy is still possible once the button is back.
  await expect(page.getByTestId("market-buy")).toBeEnabled();
  await openRealStep(page, 3);
  await page.getByTestId("market-buy").click();
  await expect(page.getByTestId("market-selected-holding")).toHaveText(/0\.50 paper shares/i);
  await openRealStep(page, 3);
  await expect(page.getByTestId("market-sell")).toBeEnabled();
  await page.getByTestId("market-sell").dblclick();
  await expect(page.getByTestId("market-selected-holding")).toHaveText(/0\.25 paper shares/i);
  await openRealStep(page, 3);
  await expect(page.getByTestId("market-desk-activity").getByRole("listitem")).toHaveCount(3);
});

test("F3: recent paper activity lists the three newest trades, newest first", async ({ page }) => {
  await page.goto("/try/explore/real");
  await chooseReason(page);
  for (const [i, price] of ["100.00", "110.00", "120.00", "130.00", "140.00"].entries()) {
    await savePrice(page, price, localDate(4 - i));
    await openRealStep(page, 3);
    await page.getByTestId("market-quantity-input").fill("1");
    await expect(page.getByTestId("market-buy")).toBeEnabled();
    await page.getByTestId("market-buy").click();
    await expect(page.getByTestId("market-selected-holding")).toHaveText(new RegExp(`you hold ${i + 1}\\.00 paper shares`, "i"));
  }
  await openRealStep(page, 3);
  const items = page.getByTestId("market-desk-activity").getByRole("listitem");
  await expect(items).toHaveCount(3);
  await expect(items.nth(0)).toContainText("$140.00");
  await expect(items.nth(1)).toContainText("$130.00");
  await expect(items.nth(2)).toContainText("$120.00");
});

test("F8/F9/F10/F11: price and date limits are explained, the default date is local today, and Buy is in view after saving", async ({ page }) => {
  await page.goto("/try/explore/real");
  await chooseReason(page);
  await openRealStep(page, 2);
  const today = await page.evaluate(() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; });
  await expect(page.getByTestId("market-quote-date")).toHaveValue(today);
  await page.getByTestId("market-price-input").fill("99999999");
  await expect(page.getByTestId("market-price-too-high")).toContainText("$1,000,000.00");
  await expect(page.getByTestId("market-quote-submit")).toBeDisabled();
  await page.getByTestId("market-price-input").fill("150.00");
  await page.getByTestId("market-quote-date").fill("1990-01-01");
  await expect(page.getByTestId("market-date-too-old")).toBeVisible();
  await expect(page.getByTestId("market-quote-submit")).toBeDisabled();
  await page.getByTestId("market-quote-date").fill(today);
  await expect(page.getByTestId("market-date-too-old")).toHaveCount(0);
  await page.getByTestId("market-quote-submit").click();
  await openRealStep(page, 3);
  await expect(page.getByTestId("market-buy")).toBeInViewport();
});

test("F14: restarting the paper portfolio asks first, and Keep cancels", async ({ page }) => {
  await page.goto("/try/explore/real");
  await chooseReason(page);
  await savePrice(page, "200.00");
  await openRealStep(page, 3);
  await page.getByTestId("market-buy").click();
  await openRealStep(page, 4);
  await expect(page.getByTestId("market-cash")).toContainText("$950.00");
  await page.getByTestId("focus-close").click(); // the restart is on the start screen, for the whole paper book
  await expect(page.getByTestId("market-cash")).toContainText("$950.00");
  await page.getByTestId("market-reset").click();
  await expect(page.getByRole("alertdialog")).toContainText(/restart the paper portfolio\?/i);
  await page.getByTestId("market-reset-cancel").click();
  await expect(page.getByTestId("market-cash")).toContainText("$950.00");
  await page.getByTestId("market-reset").click();
  await page.getByTestId("market-reset-confirm").click();
  await expect(page.getByTestId("market-cash")).toContainText("$1,000.00");
  await tab(page, "Portfolio").click();
  await expect(page.getByTestId("portfolio-available")).toHaveText("100");
});

test("F4 + F13: after approved exceptions the Parent can still tighten the Key; the summary list is well formed and targets are large", async ({ page }) => {
  await page.goto("/try/explore/markets");
  for (const choice of [/a bigger choice \(25\)/i]) {
    await page.getByTestId("practice-this").click();
    await page.getByRole("button", { name: choice }).click();
    await page.getByTestId("make-choice").click();
    await page.getByTestId("to-parent").click();
    await page.getByTestId("approve-once").click();
    await page.getByTestId("hand-back").click();
    await page.getByTestId("use-approval").click();
  }
  // 25 used through an approved exception. Tighten to 5 per choice and a period of 20, below what was used.
  await page.locator('[data-testid="switch-to-parent"]:visible, a[aria-label^="Parent"]:visible').first().click();
  await page.getByRole("navigation", { name: "Parent" }).getByRole("link", { name: "My Key" }).click();
  await expect(page.getByTestId("parent-key-now")).toContainText("35");
  await page.getByLabel("Max credits per action").fill("5");
  await page.getByLabel("Total credits this practice period").fill("20");
  await expect(page.getByTestId("key-period-exhausted")).toContainText(/already used 25 credits/i);
  await page.getByRole("button", { name: /explicitly update standing key/i }).click();
  await expect(page.getByTestId("key-result")).toContainText(/parent explicitly changed the standing practice key/i);
  await expect(page.getByTestId("key-result")).toContainText(/25 credits were already used this period/i);
  await expect(page.getByTestId("parent-key-now")).toContainText(/0\s*of 20/);
  // F13: the definition list only holds dt/dd groups.
  const bad = await page.getByTestId("parent-key-now").locator("dl").evaluate(dl =>
    [...dl.children].filter(c => c.tagName !== "DIV" || [...c.children].some(g => !["DT", "DD"].includes(g.tagName))).length);
  expect(bad).toBe(0);
  for (const label of await page.locator("fieldset label").all()) {
    const box = await label.boundingBox();
    expect(box.height, "checkbox label is the touch target").toBeGreaterThanOrEqual(44);
  }
});
