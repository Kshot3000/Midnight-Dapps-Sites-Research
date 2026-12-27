// Snippet-library core for the Compact Playground (backlog idea #9).
//
// Loads the generated catalogue (catalogue.json, built from the HERMES-6
// pattern cards by tools/build-catalogue.mjs) and offers lookup + search
// over the pattern snippets. Pure data in, pure data out — no network, no
// wallet, no proof generation. The browser page uses the snapshot in
// browser-data.mjs instead.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const appRoot = join(dirname(fileURLToPath(import.meta.url)), "..");

export function loadCatalogue() {
  return JSON.parse(readFileSync(join(appRoot, "catalogue.json"), "utf8"));
}

export function getEntry(catalogue, id) {
  return catalogue.entries.find((e) => e.id.toLowerCase() === String(id).toLowerCase()) ?? null;
}

export function readSnippet(entry) {
  if (!entry?.hasSnippet) return null;
  return readFileSync(join(appRoot, "snippets", `${entry.slug}.compact`), "utf8");
}

// The cards pin language 0.28 (compactc 0.36.1), which compactc 0.37.0 refuses.
// The page hands out this form, which both compilers accept.
export const PORTABLE_PRAGMA = "pragma language_version >= 0.28 && <= 0.29;";

export function portableSource(source) {
  const portable = source.replace(/^pragma language_version 0\.28;/m, PORTABLE_PRAGMA);
  if (portable === source) throw new Error("snippet does not pin language 0.28");
  return portable;
}

export function byCategory(catalogue, letter) {
  return catalogue.entries.filter((e) => e.id.toUpperCase().startsWith(String(letter).toUpperCase()));
}

export function search(catalogue, query) {
  const q = String(query).toLowerCase();
  if (!q) return [...catalogue.entries];
  return catalogue.entries.filter((e) =>
    [e.id, e.title, e.category, e.status, e.invariant, e.features, e.privacy, e.traps]
      .join(" ")
      .toLowerCase()
      .includes(q),
  );
}
