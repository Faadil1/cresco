// node capture-136-extra.mjs <baseUrl> <outdir>  (#136: Profile, a Parent lesson, onboarding at four widths)
import { chromium } from "/home/user/cresco/apps/web/node_modules/playwright/index.mjs";
const [base, out] = process.argv.slice(2);
const b = await chromium.launch();
for (const [vp, w, h, m] of [["1440", 1440, 900, false], ["1280", 1280, 800, false], ["390", 390, 844, true], ["375", 375, 812, true]]) {
  const p = await (await b.newContext({ viewport: { width: w, height: h }, isMobile: m, hasTouch: m })).newPage();
  for (const [name, path, act] of [
    ["profile", "/try/profile"],
    ["parent-lesson-boundary", "/try/learn/p-boundary", async () => p.getByTestId("beat-decide").getByRole("button").first().click()],
    ["parent-lesson-key", "/try/learn/p-key", async () => { for (const item of await p.getByTestId("beat-sort").locator("li[data-testid^=sort-item-]").all()) await item.getByRole("button").first().click(); }],
    ["onb-goal-selected", "/try/goal", async () => p.getByRole("radio", { name: /new bike/i }).click()],
  ]) {
    await p.goto(base + path, { waitUntil: "networkidle" });
    await p.waitForFunction(() => document.documentElement.dataset.familyReady === "1");
    if (act) await act().catch(() => {});
    await p.waitForTimeout(400);
    await p.screenshot({ path: `${out}/${vp}-${name}.png` });
  }
  await p.close();
}
await b.close();
console.log("done");
