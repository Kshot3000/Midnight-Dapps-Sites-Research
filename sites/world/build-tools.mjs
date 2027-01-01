// Bundles the 3D openings of the pages that have no build step of their own, each into its folder's scene.js.
// Run: npm ci && node build-tools.mjs
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

export const here = fileURLToPath(new URL("./", import.meta.url));
export const scenes = { dust: "apps/dust-planner", sorter: "apps/dapp-auditor", windows: "apps/privacy-score", bricks: "apps/compact-playground", spotlights: "apps/blackbox/ui", beads: "sites/nightsage", phone: "sites/hub/android-prover" };
// Each bundle carries a hash of its sources, so a test can tell when it is out of date.
export function sceneHash(name) {
  const hash = createHash("sha256");
  for (const file of ["package-lock.json", "loop.mjs", "opening.mjs", `tools/${name}.mjs`]) hash.update(file + "\n" + readFileSync(here + file, "utf8").replaceAll("\r\n", "\n"));
  return hash.digest("hex").slice(0, 16);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { build } = await import("esbuild");
  for (const [name, folder] of Object.entries(scenes)) {
    const result = await build({
      absWorkingDir: here, entryPoints: [`tools/${name}.mjs`], outfile: `../../${folder}/scene.js`,
      bundle: true, minify: true, format: "esm", target: "es2022", legalComments: "none", metafile: true,
      banner: { js: `/* Built from sites/world/tools/${name}.mjs (${sceneHash(name)}). Includes three.js, MIT, Copyright 2010-2026 three.js authors. */` },
    });
    for (const [file, { bytes }] of Object.entries(result.metafile.outputs)) console.log(file, Math.round(bytes / 1024) + " KB");
  }
}
