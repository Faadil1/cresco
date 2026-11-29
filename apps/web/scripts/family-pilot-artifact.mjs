// Identifies one exact pilot artifact (R6). Shared by the pilot build check, which writes
// dist/FAMILY_PILOT_MANIFEST.json, and by verify-family-pilot-artifact.mjs, which re-checks it
// on the machine that will serve the session. Pure Node: works the same on Windows and Linux.
//
// The artifact hash is SHA-256 over "<relative path>\0<file sha256>\n" for every file in
// dist/client and dist/server, sorted by path (forward slashes). Wrangler's local state
// folders (.wrangler) and the manifest itself are not part of the artifact.
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";

export const MANIFEST = "dist/FAMILY_PILOT_MANIFEST.json";
const ROOTS = ["dist/client", "dist/server"];

function walk(dir) {
  return readdirSync(dir).flatMap(name => {
    if (name === ".wrangler") return [];
    const full = join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });
}

export function artifactDigest(web) {
  const files = ROOTS.flatMap(root => walk(join(web, root)))
    .map(full => ({ path: relative(web, full).split(sep).join("/"), full }))
    .sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  const total = createHash("sha256");
  let bytes = 0;
  for (const f of files) {
    const data = readFileSync(f.full);
    bytes += data.length;
    total.update(`${f.path}\0${createHash("sha256").update(data).digest("hex")}\n`);
  }
  return { files: files.length, bytes, sha256: total.digest("hex") };
}

export function gitIdentity(web) {
  const git = args => execFileSync("git", args, { cwd: web, encoding: "utf8" }).trim();
  try {
    const status = git(["status", "--porcelain", "--untracked-files=normal", "--", ".", ":(exclude)dist"]);
    return { commit: git(["rev-parse", "HEAD"]), clean: status === "", changedPaths: status ? status.split("\n").length : 0 };
  } catch {
    return { commit: "UNKNOWN", clean: false, changedPaths: -1 };
  }
}
