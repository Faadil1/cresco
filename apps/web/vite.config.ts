import { defineConfig } from "vite";
import vinext from "vinext";
import { cloudflare } from "@cloudflare/vite-plugin";
import { fileURLToPath } from "node:url";
import { execSync } from "node:child_process";

// Build stamp: the exact commit this bundle was built from, so the public
// runtime can be bound to a commit by looking at the page. Workers Builds
// sets WORKERS_CI_COMMIT_SHA; GitHub Actions sets GITHUB_SHA.
function buildSha() {
  const fromEnv = process.env.WORKERS_CI_COMMIT_SHA || process.env.GITHUB_SHA;
  if (fromEnv) return fromEnv;
  try {
    return execSync("git rev-parse HEAD", { stdio: ["ignore", "pipe", "ignore"] }).toString().trim();
  } catch {
    return "unknown";
  }
}
process.env.NEXT_PUBLIC_CRESCO_BUILD_SHA ||= buildSha();

// The Colosseum Worker "cresco" is NEVER the target of a Family build.
// Missing or historic API origin must fail at build time, not fall back to the
// submitted stocklana API. This branch does not deploy anything.
const familyBuild = process.env.CRESCO_FAMILY_BUILD === "1";
const publicDemo = familyBuild && process.env.CRESCO_FAMILY_PUBLIC_DEMO === "1";
// F16 private staging: the pilot configuration (public demo + pilot), built from the pruned
// Family-only app tree (src/family-staging/app) into a separate, access-gated Worker.
const staging = process.env.CRESCO_FAMILY_STAGING === "1";
// Public Family beta: the same pilot configuration and pruned Family tree pattern
// (src/family-beta/app, plus the beta disclosure), into a separate public Worker without Access.
const beta = process.env.CRESCO_FAMILY_PUBLIC_BETA === "1";
if (beta && (staging || !(publicDemo && process.env.NEXT_PUBLIC_CRESCO_FAMILY_PILOT === "1"))) {
  throw new Error("FAMILY_BETA_REQUIRES_PUBLIC_DEMO_PILOT_BUILD_AND_NOT_STAGING");
}
const pruned = staging || beta;
if (staging && !(publicDemo && process.env.NEXT_PUBLIC_CRESCO_FAMILY_PILOT === "1")) {
  throw new Error("FAMILY_STAGING_REQUIRES_PUBLIC_DEMO_PILOT_BUILD");
}
if (familyBuild) {
  const origin = process.env.NEXT_PUBLIC_CRESCO_API_URL ?? "";
  if (publicDemo && origin) {
    throw new Error("PUBLIC_FAMILY_DEMO_MUST_NOT_CONNECT_TO_ANY_API");
  }
  if (!publicDemo && !/^https:\/\/cresco-family-api\.[-a-z0-9.]+$/i.test(origin)) {
    throw new Error("FAMILY_BUILD_REQUIRES_DEDICATED_API_ORIGIN");
  }
  process.env.NEXT_PUBLIC_CRESCO_FAMILY_ONLY = "1";
  process.env.NEXT_PUBLIC_CRESCO_FAMILY_SETUP_ONLY = publicDemo ? "0" : "1";
}

export default defineConfig({
  // F16 staging: generate source maps for every environment so the build check can inventory the
  // exact bundled sources and packages; the check then deletes every map and map reference, and
  // the staging Worker config sets upload_source_maps: false.
  ...(pruned ? { build: { sourcemap: true }, environments: { client: { build: { sourcemap: true } }, rsc: { build: { sourcemap: true } }, ssr: { build: { sourcemap: true } } } } : {}),
  define: {
    "process.env.NEXT_PUBLIC_CRESCO_BUILD_SHA": JSON.stringify(process.env.NEXT_PUBLIC_CRESCO_BUILD_SHA),
    "process.env.NEXT_PUBLIC_CRESCO_FAMILY_ONLY": JSON.stringify(familyBuild ? "1" : "0"),
    "process.env.NEXT_PUBLIC_CRESCO_FAMILY_SETUP_ONLY": JSON.stringify(familyBuild && !publicDemo ? "1" : "0"),
    "process.env.NEXT_PUBLIC_CRESCO_API_URL": JSON.stringify(publicDemo ? "" : (process.env.NEXT_PUBLIC_CRESCO_API_URL ?? "")),
  },
  resolve: {
    alias: {
      // F16 staging only: the Worker entry is the access gate, which wraps vinext's own handler.
      ...(staging ? { "vinext/server/fetch-handler": fileURLToPath(new URL("./src/family-staging/worker.ts", import.meta.url)) } : {}),
      // Public beta only: the Worker entry is the public beta handler (no access gate).
      ...(beta ? { "vinext/server/fetch-handler": fileURLToPath(new URL("./src/family-beta/worker.ts", import.meta.url)) } : {}),
      // @solana/web3.js (loaded on demand in the browser to sign guardian
      // transactions) depends on rpc-websockets, which only exports "browser"
      // and "node" conditions. Worker builds have neither: use the browser build.
      "rpc-websockets": fileURLToPath(new URL("./node_modules/rpc-websockets/dist/index.browser.mjs", import.meta.url)),
    },
  },
  plugins: [
    vinext(staging ? { appDir: "src/family-staging" } : beta ? { appDir: "src/family-beta" } : {}),
    cloudflare({
      configPath: staging ? "./wrangler.family-staging.jsonc" : beta ? "./wrangler.family-beta.jsonc" : familyBuild ? "./wrangler.family.jsonc" : "./wrangler.jsonc",
      viteEnvironment: {
        name: "rsc",
        childEnvironments: ["ssr"],
      },
    }),
  ],
});
