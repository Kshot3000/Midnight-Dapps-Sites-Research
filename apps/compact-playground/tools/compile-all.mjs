// Compile gate: every snippet in the catalogue must compile standalone
// with the pinned toolchain — compactc 0.36.1, language 0.28.0 — using
// --skip-zk (the same gate the HERMES-6 cards record). This independently
// re-runs the cards' compile claims against the extracted snippets.
//
// Usage: COMPACTC=/path/to/compactc node tools/compile-all.mjs
// (defaults to `compactc` on PATH). Exits non-zero if any snippet fails.
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { loadCatalogue } from "../src/catalogue.mjs";

const appRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const compactc = process.env.COMPACTC || "compactc";
const catalogue = loadCatalogue();
const withSnippets = catalogue.entries.filter((e) => e.hasSnippet);

let failed = 0;
for (const entry of withSnippets) {
  const out = mkdtempSync(join(tmpdir(), `playground-${entry.slug}-`));
  try {
    execFileSync(compactc, ["--skip-zk", join(appRoot, "snippets", `${entry.slug}.compact`), out], {
      stdio: "pipe",
    });
    console.log(`ok   ${entry.id} ${entry.slug}`);
  } catch (err) {
    failed += 1;
    console.log(`FAIL ${entry.id} ${entry.slug}`);
    console.log(String(err.stdout ?? "") + String(err.stderr ?? ""));
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
}
console.log(`compile gate: ${withSnippets.length - failed}/${withSnippets.length} snippets compiled (compactc 0.36.1, --skip-zk)`);
if (failed > 0) process.exit(1);
