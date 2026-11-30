// Pure helpers for the Wrangler dry-run checks (no I/O). Wrangler prints paths with the host
// separator: "\" on Windows, "/" elsewhere. Every reported path is normalized to "/" BEFORE any
// comparison; comparisons stay strict (same items, same count, same order after sorting).

/** "\" -> "/", and drop a leading "./" or "/" (Wrangler prints both forms for asset paths). */
export function normalizeReportedPath(path) {
  return String(path).replace(/\\/g, "/").replace(/^\.\//, "").replace(/^\/+/, "");
}

/** Assets Wrangler reports as ignored ("Ignoring asset: <path>"), normalized and sorted. Duplicates are kept. */
export function ignoredAssetsFromOutput(output) {
  return [...String(output).matchAll(/Ignoring asset: (\S+)/g)].map(m => normalizeReportedPath(m[1])).sort();
}

/** Modules listed in Wrangler's upload table ("│ <path> │ esm │"), normalized. */
export function listedModulesFromOutput(output) {
  return [...String(output).matchAll(/│\s+(\S+)\s+│\s+esm\s+│/g)].map(m => normalizeReportedPath(m[1])).filter(m => m !== "Name");
}

/** The exact set of client files Wrangler must ignore for the Family artifacts. */
export const EXPECTED_IGNORED_ASSETS = Object.freeze([".assetsignore", ".vite", ".vite/manifest.json", "_headers"]);

/** Strict list equality after sorting both sides: any missing, extra or duplicated entry fails. */
export function sameSortedList(actual, expected) {
  const a = [...actual].sort();
  const e = [...expected].sort();
  return a.length === e.length && a.every((v, i) => v === e[i]);
}
