import { expect } from "@playwright/test";

// The suite runs against one of two artifacts. FAMILY_PILOT_BUILD=1 means the
// server under test is the supervised pilot build (`npm run build:family-pilot`):
// no third-party chart, only "Hypothetical practice price", outside sources as text.
// Tests branch on this to assert the pilot behaviour; they are not skipped.
export const PILOT = process.env.FAMILY_PILOT_BUILD === "1";

const LOCAL_HOSTS = new Set(["127.0.0.1", "localhost", "[::1]"]);
/** Any http(s)/ws request whose host is not this machine. */
export function isExternalRequest(url) {
  let parsed;
  try { parsed = new URL(url); } catch { return false; }
  if (!/^(https?|wss?):$/.test(parsed.protocol)) return false;
  return !LOCAL_HOSTS.has(parsed.hostname);
}

// Wait until the in-memory Family app has hydrated after a full page load.
// Server-rendered buttons are visible earlier but do nothing until React attaches.
// In a pilot run it also records every request that leaves this machine,
// on every page of the test (popups included), and fails the test if any did.
export function waitForFamilyReady(test) {
  const externalByPage = new WeakMap();
  test.beforeEach(async ({ page, context }) => {
    if (PILOT) {
      const seen = [];
      externalByPage.set(page, seen);
      context.on("request", request => { if (isExternalRequest(request.url())) seen.push(request.url()); });
      context.on("page", popup => seen.push("popup:" + popup.url()));
    }
    for (const method of ["goto", "reload"]) {
      const original = page[method].bind(page);
      page[method] = async (...args) => {
        const response = await original(...args);
        if (new URL(page.url()).pathname.startsWith("/try")) {
          await page.waitForFunction(() => document.documentElement.dataset.familyReady === "1");
        }
        return response;
      };
    }
  });
  test.afterEach(async ({ page }) => {
    if (!PILOT) return;
    expect(externalByPage.get(page) ?? [], "pilot build: no request may leave 127.0.0.1, and no window may open").toEqual([]);
  });
}

// The three onboarding steps, waiting for each step's own address before the next click.
// (Clicking "Next" and then /next|skip/ without waiting can hit the first page's "Next"
// twice while the client-side navigation is still in flight.)
export async function finishOnboarding(page) {
  const nav = () => page.getByRole("navigation", { name: "Previous and next chapter" });
  await nav().getByRole("link", { name: "Next", exact: true }).click();
  await page.waitForURL(/\/try\/goal\/interests$/);
  await nav().getByRole("link", { name: /next|skip/i }).click();
  await page.waitForURL(/\/try\/goal\/ready$/);
  await nav().getByRole("link", { name: "Open my Home" }).click();
  await page.waitForURL(/\/try\/home$/);
}

// Real companies: a start screen and five step screens, one address each
// (/try/explore/real/<company>/<step>). These helpers move between them the way a child would,
// in-app (a full page load would reset the in-memory session).
export const REAL_STEPS = ["understand", "reason", "price", "trade", "outcome"];
// The old one-page lab numbered 4 steps; tests written for it keep their numbers.
const LEGACY_STEP = { 1: "understand", 2: "price", 3: "trade", 4: "outcome" };

async function onStartScreen(page) {
  return page.getByTestId("real-companies-screen").isVisible().catch(() => false);
}
/** Choose a company from the start screen (closing a step screen first). Lands on its resume step. */
export async function selectRealCompany(page, id) {
  if (!(await onStartScreen(page))) {
    if (await page.getByTestId("focus-close").count()) await page.getByTestId("focus-close").click();
    else await page.goto("/try/explore/real");
    await page.waitForURL(/\/try\/explore\/real$/);
  }
  await page.getByTestId("real-company-select-" + id).click();
  await expect(page.getByTestId("real-step-screen")).toHaveAttribute("data-company", id);
}
/** The company of the step screen shown, or null on the start screen. */
export async function realCompany(page) {
  const screen = page.getByTestId("real-step-screen");
  return (await screen.count()) ? screen.getAttribute("data-company") : null;
}
/** Open a step by name through the five-step progress bar (or Continue from step 1 to unlock step 2). */
export async function goRealStep(page, step) {
  if (!(await realCompany(page))) await selectRealCompany(page, "apple");
  const screen = page.getByTestId("real-step-screen");
  if ((await screen.getAttribute("data-step")) === step) return;
  const company = await realCompany(page);
  const target = page.getByTestId(`real-progress-${step}`);
  if (step === "reason" && (await target.getAttribute("href")) === null) {
    // Step 2 opens once step 1 has been read: Continue from it.
    await goRealStep(page, "understand");
    await page.getByTestId("real-step-continue").click();
  } else {
    const href = await target.getAttribute("href");
    if (href === null) throw new Error(`Real companies: step "${step}" is locked for ${company}`);
    await target.click();
  }
  await expect(screen).toHaveAttribute("data-step", step);
  await expect(screen).toHaveAttribute("data-company", company);
}
/** Kept for tests written for the one-page lab: 1 understand, 2 price, 3 trade, 4 outcome. */
export async function openRealStep(page, n) {
  await goRealStep(page, LEGACY_STEP[n]);
}

// Real companies ask "why would you choose it?" before a paper buy (issue #130 P2).
export async function chooseReason(page, name = /many people|schools and businesses|members come back|many shops/i) {
  await goRealStep(page, "reason");
  await page.getByTestId("real-reason").getByRole("button", { name }).click();
  await page.getByTestId("real-reason-feedback").waitFor();
}

/** Save a dated price on the price screen. In the pilot build the only source is the hypothetical one. */
export async function saveRealPrice(page, price, { source = null, date = null } = {}) {
  await goRealStep(page, "price");
  if (source) await page.getByTestId("market-quote-source").selectOption(source);
  if (date) await page.getByTestId("market-quote-date").fill(date);
  await page.getByTestId("market-price-input").fill(price);
  await page.getByTestId("market-quote-submit").click();
}

// Work through any interactive lesson the way a child would: answer each
// activity (trying groups/values until correct), then the check. Used by #132.
export async function completeInteractiveLesson(page, { expectWrongFirst = true } = {}) {
  const next = () => page.getByRole("button", { name: /next idea|quick check/i });
  for (let guard = 0; guard < 8; guard++) {
    if (await page.getByTestId("lesson-quiz").isVisible()) break;
    await expect(next()).toBeDisabled();
    if (await page.getByTestId("beat-decide").isVisible()) {
      await page.getByTestId("beat-decide").getByRole("button").first().click();
      await expect(page.getByTestId("decision-consequence")).toBeVisible();
    } else if (await page.getByTestId("beat-sort").isVisible()) {
      for (const item of await page.getByTestId("beat-sort").locator("li[data-testid^=sort-item-]").all()) {
        for (const bucket of await item.getByRole("button").all()) {
          if ((await item.getAttribute("data-state")) === "right") break;
          await bucket.click();
        }
        await expect(item).toHaveAttribute("data-state", "right");
      }
    } else if (await page.getByTestId("beat-allocate").isVisible()) {
      const allocate = page.getByTestId("beat-allocate");
      for (let i = 0; i < 30 && await page.getByTestId("allocate-met").count() === 0; i++) {
        const problems = await page.getByTestId("allocate-problems").innerText();
        const needs = /(.+) needs at least/.exec(problems);
        const over = /(.+) is more than/.exec(problems);
        if (needs) await page.getByRole("button", { name: `More for ${needs[1].trim()}` }).click();
        else if (over) await page.getByRole("button", { name: `Less for ${over[1].trim()}` }).click();
        else if (/still to place/.test(problems)) await allocate.getByRole("button", { name: /^More for/ }).last().click();
        else await allocate.getByRole("button", { name: /^Less for/ }).last().click();
      }
      await expect(page.getByTestId("allocate-met")).toBeVisible();
    } else if (await page.getByTestId("beat-lab").isVisible()) {
      const lab = page.getByTestId("beat-lab");
      await lab.getByRole("slider").fill({ savings: "8", drop: "25", fees: "3", profit: "100", grocery: "35" }[await lab.getAttribute("data-lab")]);
      await expect(page.getByTestId("lab-goal-met")).toBeVisible();
    }
    await expect(next()).toBeEnabled();
    await next().click();
  }
  const quiz = page.getByTestId("lesson-quiz");
  const complete = page.getByRole("button", { name: /complete lesson/i });
  const choices = await quiz.getByRole("button").all();
  let sawWrong = false;
  for (const choice of choices) {
    await choice.click();
    if (await page.getByTestId("lesson-feedback").getByText(/^correct/i).count()) break;
    sawWrong = true;
    await expect(page.getByTestId("lesson-feedback")).toContainText(/hint/i);
    await expect(complete).toBeDisabled();
  }
  if (expectWrongFirst && !sawWrong) {
    // The first option was right: still prove a wrong answer is explained and blocks completion.
    await choices[choices.length - 1].click();
    await expect(page.getByTestId("lesson-feedback")).toContainText(/hint/i);
    await expect(complete).toBeDisabled();
    for (const choice of choices) {
      await choice.click();
      if (await page.getByTestId("lesson-feedback").getByText(/^correct/i).count()) break;
    }
  }
  await complete.click();
  await expect(page.getByTestId("lesson-done")).toBeVisible();
}
