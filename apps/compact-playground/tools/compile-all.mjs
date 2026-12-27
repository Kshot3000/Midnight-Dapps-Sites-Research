// Compile gate: every snippet, in the exact form the page hands out, must
// compile standalone with --skip-zk. Runs with compactc 0.36.1 by default;
// pass another supported version as the argument: `compile-all.mjs 0.37.0`.
//
// compactc resolution, in order: $COMPACTC, `compactc` on PATH, then the
// compact tool's version store (~/.compact/versions/<version>/*/compactc).
// Exits non-zero if that compiler is not found or any snippet fails.
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { loadCatalogue, portableSource, readSnippet } from "../src/catalogue.mjs";

const version = process.argv[2] ?? "0.36.1";

function versionStoreCandidates() {
  const dir = join(homedir(), ".compact", "versions", version);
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
      if (out.startsWith(`${version} `)) return candidate;
    } catch {
      // not runnable or wrong version — try the next candidate
    }
  }
  return null;
}

const compactc = resolveCompactc();
if (!compactc) {
  console.error(`compile gate: no working compactc ${version} found (tried $COMPACTC, PATH, ~/.compact/versions/${version})`);
  process.exit(2);
}
console.log(`compile gate: using ${compactc}`);

const catalogue = loadCatalogue();
const withSnippets = catalogue.entries.filter((e) => e.hasSnippet);

let failed = 0;
for (const entry of withSnippets) {
  const out = mkdtempSync(join(tmpdir(), `playground-${entry.slug}-`));
  try {
    const source = join(out, `${entry.slug}.compact`);
    writeFileSync(source, portableSource(readSnippet(entry)));
    execFileSync(compactc, ["--skip-zk", source, join(out, "build")], {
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
console.log(`compile gate: ${withSnippets.length - failed}/${withSnippets.length} snippets compiled (compactc ${version}, --skip-zk)`);
if (failed > 0) process.exit(1);
