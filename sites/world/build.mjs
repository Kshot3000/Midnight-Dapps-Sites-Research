// Bundles the scene into sites/hub/assets/world.js. Run: npm ci && npm run build
import { createHash } from "node:crypto";
import { globSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

export const here = fileURLToPath(new URL("./", import.meta.url));
// The bundle carries a hash of its sources, so a test can tell when it is out of date.
export function sourceHash() {
  const hash = createHash("sha256");
  for (const file of ["package-lock.json", ...globSync("src/*.mjs", { cwd: here }).map((path) => path.replaceAll("\\", "/")).sort()]) {
    hash.update(file + "\n" + readFileSync(here + file, "utf8").replaceAll("\r\n", "\n"));
  }
  return hash.digest("hex").slice(0, 16);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { build } = await import("esbuild");
  const result = await build({
    absWorkingDir: here, entryPoints: ["src/world.mjs"], outfile: "../hub/assets/world.js",
    bundle: true, minify: true, format: "esm", target: "es2022", legalComments: "none", metafile: true,
    banner: { js: `/* Built from sites/world (${sourceHash()}). Includes three.js, MIT, Copyright 2010-2026 three.js authors. */` },
  });
  for (const [file, { bytes }] of Object.entries(result.metafile.outputs)) console.log(file, Math.round(bytes / 1024) + " KB");
}
