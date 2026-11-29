// Compile gate: every snippet in the catalogue must compile standalone
// with the pinned toolchain — compactc 0.36.1, language 0.28.0 — using
// --skip-zk (the same gate the HERMES-6 cards record). This independently
// re-runs the cards' compile claims against the extracted snippets.
//
// compactc resolution, in order: $COMPACTC, `compactc` on PATH, then the
// compact tool's version store (~/.compact/versions/0.36.1/*/compactc).
// Exits non-zero if no working compactc 0.36.1 is found or any snippet
// fails to compile.
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { mkdtempSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { loadCatalogue } from "../src/catalogue.mjs";

const appRoot = join(dirname(fileURLToPath(import.meta.url)), "..");

function versionStoreCandidates() {
  const dir = join(homedir(), ".compact", "versions", "0.36.1");
  if (!existsSync(dir)) return [];
  return readdirSync(dir).map((sub) => join(dir, sub, "compactc")).filter(existsSync);
}

function resolveCompactc() {
  const candidates = [
    ...(process.env.COMPACTC ? [process.env.COMPACTC] : []),
    "compactc",
    ...versionStoreCandidates(),
  ];
  for (const candidate of candidates) {
    try {
      const out = execFileSync(candidate, ["--version"], { stdio: "pipe" }).toString();
      if (out.includes("0.36.1")) return candidate;
    } catch {
      // not runnable or wrong version — try the next candidate
    }
  }
  return null;
}

const compactc = resolveCompactc();
if (!compactc) {
  console.error("compile gate: no working compactc 0.36.1 found (tried $COMPACTC, PATH, ~/.compact/versions/0.36.1)");
  process.exit(2);
}
console.log(`compile gate: using ${compactc}`);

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
    console.log(`FAIL ${entry.id} ${entry.slug} (${err.code ?? err.status ?? "error"})`);
    console.log(String(err.stdout ?? "") + String(err.stderr ?? ""));
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
}
console.log(`compile gate: ${withSnippets.length - failed}/${withSnippets.length} snippets compiled (compactc 0.36.1, --skip-zk)`);
if (failed > 0) process.exit(1);
