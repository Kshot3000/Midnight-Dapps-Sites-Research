// Playground page for the Compact Playground (CLAUDE-PLAY-2).
// Everything runs locally in the page: the catalogue and snippet sources
// are the generated src/browser-data.mjs snapshot of the same catalogue
// the node tests exercise. No fetch, no wallet, no network, and nothing
// is compiled or proven in the browser — snippets are read-only starting
// points whose compile gate ran in CI with compactc 0.36.1.
// Entry text and snippet source are rendered with textContent /
// createElement only, so catalogue content can never inject markup.

import { BROWSER_DATA } from "./src/browser-data.mjs";

const entries = BROWSER_DATA.entries;
const searchBox = document.querySelector("#snippet-search");
const categoryBox = document.querySelector("#category-filter");
const listBox = document.querySelector("#snippet-list");
const emptyBox = document.querySelector("#results-empty");
const countBox = document.querySelector("#result-count");
const titleBox = document.querySelector("#detail-title");
const metaBox = document.querySelector("#detail-meta");
const invariantBox = document.querySelector("#detail-invariant");
const featuresBox = document.querySelector("#detail-features");
const sourceBox = document.querySelector("#detail-source");
const noteBox = document.querySelector("#detail-note");

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function matches(entry, query) {
  if (!query) return true;
  const q = query.toLowerCase();
  return [entry.id, entry.title, entry.category, entry.status, entry.invariant, entry.features]
    .join(" ")
    .toLowerCase()
    .includes(q);
}

function visibleEntries() {
  const category = categoryBox.value;
  return entries.filter(
    (entry) =>
      (category === "all" || entry.id.toUpperCase().startsWith(category)) &&
      matches(entry, searchBox.value.trim()),
  );
}

function showDetail(entry) {
  titleBox.textContent = `${entry.id} — ${entry.title}`;
  metaBox.textContent = `${entry.category} · status: ${entry.status} · card: ${entry.cardPath}`;
  invariantBox.textContent = entry.invariant;
  featuresBox.textContent = entry.features;
  if (entry.source !== null) {
    sourceBox.textContent = entry.source;
    noteBox.textContent = "Pattern core extracted byte-for-byte from its card and compile-gated with compactc 0.36.1 (language 0.28.0, --skip-zk). A starting point — not a deployed or audited contract.";
  } else {
    sourceBox.textContent = "";
    noteBox.textContent = "Reference-only card: it catalogues the pattern in prose and carries no compilable snippet.";
  }
  for (const item of listBox.querySelectorAll(".snippet-item")) {
    item.classList.toggle("selected", item.dataset.entryId === entry.id);
  }
}

function render() {
  const visible = visibleEntries();
  listBox.replaceChildren();
  for (const entry of visible) {
    const item = el("button", "snippet-item", `${entry.id} · ${entry.title}`);
    item.type = "button";
    item.dataset.entryId = entry.id;
    item.addEventListener("click", () => showDetail(entry));
    listBox.append(item);
  }
  emptyBox.hidden = visible.length > 0;
  countBox.textContent = `${visible.length} of ${entries.length} patterns`;
  if (visible.length > 0) showDetail(visible[0]);
}

for (const letter of ["A", "B", "C", "D"]) {
  const option = el("option", null, `Category ${letter}`);
  option.value = letter;
  categoryBox.append(option);
}
searchBox.addEventListener("input", render);
categoryBox.addEventListener("change", render);
render();
