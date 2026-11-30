// @vitest-environment node
import { describe, expect, it } from "vitest";
import { EXPECTED_IGNORED_ASSETS, ignoredAssetsFromOutput, listedModulesFromOutput, normalizeReportedPath, sameSortedList } from "../../scripts/family-dry-run-paths.mjs";

// Wrangler dry-run output as printed on each platform (debug log lines and the module table).
const linux = ["Ignoring asset: .assetsignore", "Ignoring asset: .vite", "Ignoring asset: _headers", "Ignoring asset: .vite/manifest.json"].join("\n");
const windows = ["Ignoring asset: .assetsignore", "Ignoring asset: .vite", "Ignoring asset: _headers", "Ignoring asset: .vite\\manifest.json"].join("\r\n");
const ok = (output: string) => sameSortedList(ignoredAssetsFromOutput(output), EXPECTED_IGNORED_ASSETS);

describe("Wrangler dry-run path checks are separator-independent and stay strict", () => {
  it("normalizes Windows and POSIX separators and leading ./ or /", () => {
    expect(normalizeReportedPath(".vite\\manifest.json")).toBe(".vite/manifest.json");
    expect(normalizeReportedPath(".vite/manifest.json")).toBe(".vite/manifest.json");
    expect(normalizeReportedPath("_next\\static\\chunks\\a.js")).toBe("_next/static/chunks/a.js");
    expect(normalizeReportedPath("./_headers")).toBe("_headers");
    expect(normalizeReportedPath("/.assetsignore")).toBe(".assetsignore");
  });
  it("accepts the exact expected ignore list as printed on Linux and on Windows", () => {
    expect(ok(linux)).toBe(true);
    expect(ok(windows)).toBe(true);
    expect(ignoredAssetsFromOutput(windows)).toEqual([...EXPECTED_IGNORED_ASSETS].sort());
  });
  it.each([
    ["a missing ignored path (Linux)", linux.replace("Ignoring asset: _headers\n", "")],
    ["a missing ignored path (Windows)", windows.replace("Ignoring asset: .vite\\manifest.json", "")],
    ["an additional ignored path (Linux)", linux + "\nIgnoring asset: wrangler.json"],
    ["an additional ignored path (Windows)", windows + "\r\nIgnoring asset: _next\\static\\chunks\\app.js"],
    ["a duplicated ignored path", linux + "\nIgnoring asset: .vite"],
    ["an unexpected path replacing an expected one", linux.replace(".vite/manifest.json", ".vite/other.json")],
    ["a different case", linux.replace("_headers", "_HEADERS")],
    ["no ignore lines at all", "Read 93 files from the assets directory"],
  ])("rejects %s", (_, output) => {
    expect(ok(output)).toBe(false);
  });
  it("module table paths are normalized the same way on both platforms", () => {
    const table = (s: string) => `│ index.js │ esm │ 1 KiB │\n│ ${s} │ esm │ 2 KiB │\n│ Name │ esm │ x │`;
    expect(listedModulesFromOutput(table("_next/static/worker-entry-x.js"))).toEqual(["index.js", "_next/static/worker-entry-x.js"]);
    expect(listedModulesFromOutput(table("_next\\static\\worker-entry-x.js"))).toEqual(["index.js", "_next/static/worker-entry-x.js"]);
  });
  it("the expected list itself is fixed", () => {
    expect([...EXPECTED_IGNORED_ASSETS]).toEqual([".assetsignore", ".vite", ".vite/manifest.json", "_headers"]);
    expect(Object.isFrozen(EXPECTED_IGNORED_ASSETS)).toBe(true);
  });
});
