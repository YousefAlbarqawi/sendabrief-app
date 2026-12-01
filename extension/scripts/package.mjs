// Builds the Chrome Web Store upload zip from the dev manifest.
//
// manifest.json is the dev manifest: it keeps the `key` field (so the unpacked
// extension keeps a stable ID locally) and allows localhost in
// externally_connectable (so the dev server can talk to the extension).
// Neither belongs in the published build, so both are stripped here.

import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync, cpSync, writeFileSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const stageDir = join(root, "build", "store");
const outDir = join(root, "build");

const ASSETS = [
  "popup.html",
  "permission.html",
  "offscreen.html",
  "dist",
  "icons",
  "fonts",
];

const manifest = JSON.parse(readFileSync(join(root, "manifest.json"), "utf8"));

delete manifest.key;

const allowed = (manifest.externally_connectable?.matches ?? []).filter(
  (match) => !/^https?:\/\/localhost(:|\/)/.test(match)
);
if (allowed.length === 0) {
  throw new Error(
    "externally_connectable has no non-localhost matches left; refusing to build a package the web app cannot reach."
  );
}
manifest.externally_connectable.matches = allowed;

rmSync(stageDir, { recursive: true, force: true });
mkdirSync(stageDir, { recursive: true });

writeFileSync(
  join(stageDir, "manifest.json"),
  JSON.stringify(manifest, null, 2) + "\n"
);

for (const asset of ASSETS) {
  cpSync(join(root, asset), join(stageDir, asset), {
    recursive: true,
    filter: (src) => !src.endsWith(".DS_Store") && !src.endsWith(".map"),
  });
}

const zipPath = join(outDir, `sendabrief-extension-${manifest.version}.zip`);
rmSync(zipPath, { force: true });
execFileSync("zip", ["-r", "-q", zipPath, "."], { cwd: stageDir });

console.log(`Packaged v${manifest.version} -> ${zipPath}`);
console.log(`externally_connectable: ${allowed.join(", ")}`);
