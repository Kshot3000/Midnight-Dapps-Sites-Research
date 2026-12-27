// Build the snippet catalogue from the HERMES-6 pattern cards.
//
// Single source of truth: research/compact-patterns/*.md (Hermes' wave-1
// cards, PR #150). This tool extracts, per card:
//   - id / title from the "### A1 ..." heading
//   - category + status from the "Category: ... · Status: ..." line
//   - the one-line invariant and the Compact-features line
//   - the privacy contract and the documented leaks/traps (or honest limits)
//   - the FIRST ```compact fenced block (the card's pattern core, trimmed
//     by the card author to compile standalone) as snippets/<card>.compact
// Cards with no compact block (reference-only cards: D4, D5, D9) are
// catalogued with hasSnippet=false — they are never given a snippet they
// do not have.
//
// Output: catalogue.json + snippets/*.compact (both committed; the test
// suite re-derives them from the cards and fails on any drift).
import { mkdirSync, readdirSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const appRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const repoRoot = join(appRoot, "..", "..");
const cardsDir = join(repoRoot, "research", "compact-patterns");
const snippetsDir = join(appRoot, "snippets");

const cardFiles = readdirSync(cardsDir)
  .filter((f) => f.endsWith(".md") && f !== "README.md")
  .sort();

const entries = [];
rmSync(snippetsDir, { recursive: true, force: true });
mkdirSync(snippetsDir, { recursive: true });

for (const file of cardFiles) {
  const slug = file.replace(/\.md$/, "");
  const text = readFileSync(join(cardsDir, file), "utf8");

  const heading = text.match(/^###\s+(\S+)\s+(.+)$/m);
  if (!heading) throw new Error(`${file}: missing "### <ID> <title>" heading`);
  const [, id, title] = heading;

  const catLine = text.match(/^Category:\s*(.+?)\s*·\s*Status:\s*(.+)$/m);
  if (!catLine) throw new Error(`${file}: missing Category/Status line`);
  const [, category, status] = catLine;

  const invariant = text.match(/^One-line invariant:\s*(.+)$/m)?.[1] ?? "";
  const features = text.match(/^Compact features[^:]*:\s*(.+)$/m)?.[1] ?? "";
  // What stays private, and what goes wrong. Every card must say so: the page
  // shows both next to the code, because a snippet copied without them is unsafe.
  const privacy = text.match(/^Privacy contract[^:\n]*:\s*(.+)$/m)?.[1];
  const traps = text.match(/^(?:Documented leaks\/traps|Honest limits)[^:\n]*:\s*(.+)$/m)?.[1];
  if (!privacy || !traps) throw new Error(`${file}: missing the privacy or leaks/traps line`);
  const verifiedLine = text.match(/^Verified:\s*(.+)$/m)?.[1] ?? "";

  const block = text.match(/```compact\n([\s\S]*?)```/);
  let snippetFile = null;
  if (block) {
    snippetFile = `${slug}.compact`;
    writeFileSync(join(snippetsDir, snippetFile), block[1].endsWith("\n") ? block[1] : block[1] + "\n");
  }

  entries.push({
    id,
    slug,
    title: title.trim(),
    category: category.trim(),
    status: status.trim(),
    invariant: invariant.trim(),
    features: features.trim(),
    privacy: privacy.trim(),
    traps: traps.trim(),
    cardPath: `research/compact-patterns/${file}`,
    hasSnippet: Boolean(block),
    snippetPath: snippetFile ? `apps/compact-playground/snippets/${snippetFile}` : null,
    cardClaimsCompileGate: /^compiled with compactc 0\.36\.1/.test(verifiedLine) || /^route A core compiled with compactc 0\.36\.1/.test(verifiedLine),
  });
}

const catalogue = {
  generatedFrom: "research/compact-patterns/*.md (HERMES-6 wave-1 pattern cards)",
  toolchain: { compactc: "0.36.1", language: "0.28.0" },
  cardCount: entries.length,
  snippetCount: entries.filter((e) => e.hasSnippet).length,
  entries,
};

writeFileSync(join(appRoot, "catalogue.json"), JSON.stringify(catalogue, null, 2) + "\n");
console.log(`catalogue: ${catalogue.cardCount} cards, ${catalogue.snippetCount} snippets`);
