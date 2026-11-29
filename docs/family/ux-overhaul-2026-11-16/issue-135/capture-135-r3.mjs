// node capture-135-r3.mjs <baseUrl> <outdir> [viewports]  (#135 round 3: all screens; run from apps/web)
// TEST DATA: the paper buy uses a typed test price of 100.00, shown as "user-entered (not verified)".
import { chromium } from "/home/user/cresco/apps/web/node_modules/playwright/index.mjs";
import { chooseReason, completeInteractiveLesson, openRealStep } from "/home/user/cresco/apps/web/e2e/family-ready.mjs";
import { writeFileSync } from "node:fs";
const [base, out, only] = process.argv.slice(2);
const VPS = [["1440", 1440, 900, false], ["1280", 1280, 800, false], ["390", 390, 844, true], ["375", 375, 812, true]]
  .filter(v => !only || only.split(",").includes(v[0]));
const b = await chromium.launch();
const metrics = [], errors = [];
for (const [vp, w, h, m] of VPS) {
  const p = await (await b.newContext({ viewport: { width: w, height: h }, isMobile: m, hasTouch: m, deviceScaleFactor: 1 })).newPage();
  const shot = async name => {
    await p.waitForTimeout(450);
    const r = await p.evaluate(() => ({ height: document.documentElement.scrollHeight, overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1 }));
    metrics.push({ vp, name, ...r });
    await p.screenshot({ path: `${out}/${vp}-${name}.png` });
    if (vp === "1440" || vp === "390") await p.screenshot({ path: `${out}/${vp}-${name}-full.png`, fullPage: true });
  };
  const step = async (label, fn) => { try { await fn(); } catch (e) { errors.push(`${vp} ${label}: ${e.message.split("\n")[0]}`); } };
  const nav = name => p.locator('nav[aria-label="Main"]:visible').getByRole("link", { name, exact: true }).click();
  const parentNav = name => p.getByRole("navigation", { name: "Parent" }).getByRole("link", { name }).click();
  const chapter = name => p.getByRole("navigation", { name: "Previous and next chapter" }).getByRole("link", { name }).click();
  await p.goto(base + "/try", { waitUntil: "networkidle" });
  await p.waitForFunction(() => document.documentElement.dataset.familyReady === "1");
  await step("onboarding", async () => {
    await shot("onb-welcome");
    await p.getByTestId("welcome-start").click(); await p.getByRole("radio", { name: /new bike/i }).click(); await shot("onb-goal");
    await chapter("Next"); await p.getByRole("button", { name: "Food & shopping" }).click(); await shot("onb-interests");
    await chapter("Next"); await shot("onb-ready");
    await chapter("Open my Home");
  });
  await step("lesson", async () => {
    await p.getByTestId("home-mission-go").click(); await shot("lesson-beat");
    await completeInteractiveLesson(p, { expectWrongFirst: false }); await shot("lesson-done");
    await p.getByTestId("lesson-back-home").click();
    await nav("Learn"); await shot("learn");
    await p.getByTestId("learn-up-next").click(); await shot("lesson-2");
    await nav("Explore").catch(() => p.goto(base + "/try/explore"));
  });
  await step("story", async () => {
    await p.goto(base + "/try/home").catch(() => {});
    await p.waitForFunction(() => document.documentElement.dataset.familyReady === "1");
  });
  // A full reload resets state; redo a short in-app path so the story steps have context.
  await step("story-path", async () => {
    await p.goto(base + "/try", { waitUntil: "networkidle" });
    await p.waitForFunction(() => document.documentElement.dataset.familyReady === "1");
    await p.getByTestId("welcome-start").click(); await p.getByRole("radio", { name: /new bike/i }).click();
    await chapter("Next"); await p.getByRole("button", { name: "Food & shopping" }).click();
    await chapter("Next"); await chapter("Open my Home");
    await nav("Explore"); await shot("explore");
    await p.getByRole("link", { name: "Open Neighborhood Markets" }).click(); await shot("company");
    await p.getByRole("button", { name: /compare food, wages/i }).click();
    await p.getByTestId("practice-this").click();
    await p.getByRole("button", { name: /a bigger choice/i }).click(); await shot("decision");
    await p.getByTestId("make-choice").click(); await shot("outcome-blocked");
    await p.getByTestId("to-parent").click(); await shot("parent-request");
    await parentNav("Overview"); await shot("parent-overview");
    await p.getByTestId("open-request").click();
    await p.getByTestId("approve-once").click(); await shot("parent-approved");
    await p.getByTestId("hand-back").click();
    await p.getByTestId("use-approval").click(); await shot("outcome-receipt");
    await nav("Portfolio"); await shot("portfolio");
  });
  await step("real", async () => {
    await nav("Explore");
    await p.getByTestId("explore-sections").getByRole("link", { name: "Real companies" }).click(); await shot("real");
    await chooseReason(p); await shot("real-reason");
    await openRealStep(p, 2);
    await p.getByTestId("market-price-input").fill("100.00");
    await p.getByTestId("market-quote-submit").click();
    await openRealStep(p, 3);
    await p.getByTestId("market-quantity-input").fill("0.25");
    await p.getByTestId("market-buy").click(); await shot("real-bought");
    await nav("Portfolio");
    await p.getByTestId("portfolio-sections").getByRole("link", { name: "Paper dollars" }).click(); await shot("paper");
  });
  await step("parent", async () => {
    await p.locator('[data-testid="switch-to-parent"]:visible, a[aria-label^="Parent"]:visible').first().click();
    await shot("parent-overview-after");
    await parentNav("My Key"); await shot("parent-key");
    await parentNav("Learn"); await shot("parent-learn");
  });
  await p.close();
}
writeFileSync(`${out}/metrics.json`, JSON.stringify({ metrics, errors }, null, 1));
console.log(errors.join("\n") || "no errors");
await b.close();
