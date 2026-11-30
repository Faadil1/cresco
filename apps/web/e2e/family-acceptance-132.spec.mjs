import { test, expect } from "@playwright/test";
import { PILOT, chooseReason, completeInteractiveLesson, openRealStep, waitForFamilyReady } from "./family-ready.mjs";

waitForFamilyReady(test);

// Issue #132 P0 regression: the founder's out-of-order journey left Paper buy
// disabled with no visible way forward on desktop. Family Worker only.
// TEST DATA: 100.00 below is a synthetic input typed by the test, not a price
// for any company, and it is never shipped or shown outside this test run.
const TEST_PRICE = "100.00";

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

// Guided journey (after 9437bf0): the out-of-order path of #132 can no longer reach a disabled
// Paper buy. Jumping straight to the trade's address shows a locked step with a visible,
// keyboard-reachable way to the step it needs; what the Child typed survives every detour.
async function jumpAheadToTrade(page) {
  // The founder's order: straight to the paper trade, before any reason or price.
  await page.goto("/try/explore/real/apple/trade");
  const locked = page.getByTestId("real-step-locked");
  await expect(locked).toBeVisible();
  await expect(locked).toBeInViewport();
  await expect(page.getByTestId("market-buy")).toHaveCount(0); // never a disabled buy with no way forward
  await expect(page.getByTestId("real-step-locked-go")).toBeInViewport();
}

async function finishAndVerify(page, net) {
  // A typed price survives Back and Continue before it is saved.
  await page.getByTestId("market-price-input").fill(TEST_PRICE);
  await page.getByTestId("real-step-back").click();
  await expect(page.getByTestId("real-step-screen")).toHaveAttribute("data-step", "reason");
  await page.getByTestId("real-step-continue").click();
  await expect(page.getByTestId("market-price-input")).toHaveValue(TEST_PRICE);
  await page.getByTestId("market-quote-submit").click();
  await expect(page.getByTestId("market-current-quote")).toContainText("$100.00");
  await page.getByTestId("real-step-continue").click();
  // A typed quantity survives going back to the price and returning.
  await page.getByTestId("market-quantity-input").fill("0.25");
  await page.getByTestId("real-step-back").click();
  await page.getByTestId("real-step-continue").click();
  await expect(page.getByTestId("market-quantity-input")).toHaveValue("0.25");
  await expect(page.getByTestId("market-buy")).toBeEnabled();
  // Choosing a reason never trades by itself.
  await expect(page.getByTestId("market-selected-holding")).toContainText("0.00 paper shares");
  await expect(page.getByTestId("market-desk-price")).toContainText("$100.00");
  await page.getByTestId("market-buy").click();
  await expect(page.getByTestId("market-action-feedback")).toContainText(/no real order/i);
  await expect(page.getByTestId("market-selected-holding")).toContainText("0.25 paper shares");
  // Per-company isolation: Microsoft still needs its own reason (its trade stays locked), and
  // its own quantity; Apple's is kept when we come back.
  await page.getByTestId("focus-close").click();
  await page.getByTestId("real-company-select-microsoft").click();
  await expect(page.getByTestId("real-progress-trade")).not.toHaveAttribute("href", /.+/);
  await expect(page.getByTestId("real-progress-reason")).not.toHaveAttribute("href", /.+/);
  await page.getByTestId("focus-close").click();
  await expect(page.getByTestId("real-company-apple")).toHaveAttribute("data-resume", "outcome");
  await page.getByTestId("real-company-select-apple").click();
  await page.getByTestId("real-progress-trade").click();
  await expect(page.getByTestId("market-quantity-input")).toHaveValue("0.25");
  // The pretend-credit book is independent.
  await page.getByTestId("focus-close").click();
  await tab(page, "Portfolio").click();
  await expect(page.getByTestId("portfolio-available")).toHaveText("100");
  await page.getByTestId("portfolio-sections").getByRole("link", { name: "Paper dollars" }).click();
  await expect(page.getByTestId("paper-cash")).toContainText("$975.00");
  expect(net.writes).toEqual([]);
  expect(net.external, "no third-party request without chart opt-in").toEqual([]);
}

const viewports = [["1440x900", 1440, 900], ["1280x800", 1280, 800]];

for (const [label, width, height] of viewports) {
  test.describe(`P0 ${label}`, () => {
    test.use({ viewport: { width, height } });
    test(`P0 (${label}): a jump ahead is never a dead end; keyboard only to the reason, then buy 0.25`, async ({ page }, testInfo) => {
      test.skip(/webkit|iphone/.test(testInfo.project.name), "phone project covers phones");
      const net = watch(page);
      await jumpAheadToTrade(page);
      await testInfo.attach(`p0-${label}-locked.png`, { body: await page.screenshot(), contentType: "image/png" });
      await page.getByTestId("real-step-locked-go").focus();
      await page.keyboard.press("Enter");
      await expect(page.getByTestId("real-step-screen")).toHaveAttribute("data-step", "understand");
      await page.getByTestId("real-step-continue").focus();
      await page.keyboard.press("Enter");
      await expect(page.getByTestId("real-step-screen")).toHaveAttribute("data-step", "reason");
      // Continue explains why it waits.
      await expect(page.getByTestId("real-step-continue")).toBeDisabled();
      await expect(page.getByTestId("real-step-continue-why")).toContainText(/pick a reason/i);
      const choice = page.getByTestId("real-reason").getByRole("button", { name: /keep paying for its products/i });
      await choice.focus();
      await page.keyboard.press("Enter");
      await expect(page.getByTestId("real-reason-feedback")).toHaveAttribute("data-strong", "true");
      await testInfo.attach(`p0-${label}-reason.png`, { body: await page.screenshot(), contentType: "image/png" });
      await page.getByTestId("real-step-continue").focus();
      await page.keyboard.press("Enter");
      await expect(page.getByTestId("real-step-screen")).toHaveAttribute("data-step", "price");
      await finishAndVerify(page, net);
    });
  });
}

test("P0 (phone, touch): a jump ahead is never a dead end; tap through to the reason, then buy 0.25", async ({ page }, testInfo) => {
  test.skip((page.viewportSize()?.width ?? 0) >= 1024, "desktop sizes run above");
  const net = watch(page);
  await jumpAheadToTrade(page);
  await testInfo.attach("p0-phone-locked.png", { body: await page.screenshot(), contentType: "image/png" });
  await page.getByTestId("real-step-locked-go").tap().catch(() => page.getByTestId("real-step-locked-go").click());
  await page.getByTestId("real-step-continue").click();
  await expect(page.getByTestId("real-reason")).toBeInViewport();
  await page.getByTestId("real-reason").getByRole("button", { name: /keep paying for its products/i }).click();
  await expect(page.getByTestId("real-step-continue")).toBeInViewport();
  await page.getByTestId("real-step-continue").click();
  await finishAndVerify(page, net);
});

// ---------------------------------------------------------------------------
// P1: all 17 Child lessons are interactive. Complete every one in-app, prove a
// wrong answer is explained and blocks completion, progress counts each lesson
// exactly once, and neither ledger nor the Key moves.
// ---------------------------------------------------------------------------
test("P1: all 17 Child lessons teach through activities and complete exactly once", async ({ page }, testInfo) => {
  test.slow();
  const net = watch(page);
  await page.goto("/try/learn");
  const ids = await page.getByTestId("learn-chapters").locator("a[data-testid^=learn-lesson-]").evaluateAll(links => links.map(a => a.dataset.testid.replace("learn-lesson-", "")));
  expect(ids).toHaveLength(17);
  for (const [index, id] of ids.entries()) {
    await page.getByTestId(`learn-lesson-${id}`).click();
    await expect(page.getByTestId("lesson-interactive"), id).toBeVisible();
    await expect(page.getByText(/interactive/i).first()).toBeVisible();
    await completeInteractiveLesson(page);
    if (index === 0) await testInfo.attach("p1-first-lesson-done.png", { body: await page.screenshot(), contentType: "image/png" });
    // Back to Learn in-app (the close button); progress grows by exactly one.
    await page.getByRole("link", { name: /close lesson/i }).click();
    await expect(page.getByTestId("learn-progress")).toContainText(`${index + 1} of 17`);
    await expect(page.getByTestId(`learn-lesson-${id}`)).toContainText(/done/i);
  }
  // Re-doing a finished lesson does not count twice.
  await page.getByTestId(`learn-lesson-${ids[0]}`).click();
  await page.getByRole("link", { name: /close lesson/i }).click();
  await expect(page.getByTestId("learn-progress")).toContainText("17 of 17");
  await expect(page.getByTestId("learn-complete")).toBeVisible();
  // Learning never moves money or the Key.
  await tab(page, "Portfolio").click();
  await expect(page.getByTestId("portfolio-available")).toHaveText("100");
  await expect(page.getByTestId("portfolio-spent")).toHaveText("0");
  await page.getByTestId("portfolio-sections").getByRole("link", { name: "Paper dollars" }).click();
  await expect(page.getByTestId("paper-cash")).toContainText("$1,000.00");
  await tab(page, "Home").click();
  await expect(page.getByTestId("home-key")).toContainText("15 credits");
  await tab(page, "Profile").click();
  await expect(page.getByTestId("profile-wins")).toContainText(/finished child lessons\s*earned/i);
  expect(net.writes).toEqual([]);
  expect(net.external).toEqual([]);
});

test("visual: motion respects reduced-motion, the goal jar is described, the trail stays a plain list", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/try/learn");
  const next = page.getByTestId("learn-chapters").locator("[aria-current=step] .anim-glow");
  await expect(next).toHaveCount(1);
  expect(await next.evaluate(el => getComputedStyle(el).animationName)).toBe("none");
  await page.emulateMedia({ reducedMotion: "no-preference" });
  expect(await next.evaluate(el => getComputedStyle(el).animationName)).toBe("cresco-glow");
  // 17 stops, each a real link with a readable name.
  await expect(page.getByTestId("learn-chapters").getByRole("listitem")).toHaveCount(17);
  await page.locator('nav[aria-label="Main"]:visible').getByRole("link", { name: "Home", exact: true }).click();
  await expect(page.getByTestId("goal-jar")).toHaveAttribute("aria-label", /0 of 60 pretend credits saved/);
});

test("prices: automatic data is honestly unavailable, and an old manual price is flagged as stale", async ({ page }) => {
  const net = watch(page);
  await page.goto("/try/explore/real");
  await chooseReason(page);
  await openRealStep(page, 2);
  await expect(page.getByTestId("market-source-status")).toHaveAttribute("data-status", "manual-only");
  await expect(page.getByTestId("market-source-status")).toContainText(PILOT
    ? /every price is an invented practice price/i
    : /not available yet/i);
  await expect(page.getByTestId("market-approved-quote")).toHaveCount(0);
  // TEST DATA: a synthetic 100.00 dated 30 days ago.
  const old = new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10);
  await page.getByTestId("market-quote-date").fill(old);
  await page.getByTestId("market-price-input").fill(TEST_PRICE);
  await page.getByTestId("market-quote-submit").click();
  await openRealStep(page, 2);
  await expect(page.getByTestId("market-price-stale")).toContainText(/30 days old/);
  expect(net.external).toEqual([]);
});
