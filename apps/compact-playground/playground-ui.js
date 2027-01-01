// Playground page for the Compact Playground (CLAUDE-PLAY-2).
// Everything runs locally in the page: the catalogue and snippet sources
// are the generated src/browser-data.mjs snapshot of the same catalogue
// the node tests exercise. No fetch, no wallet, no network, and nothing
// is compiled or proven in the browser — snippets are read-only starting
// points; CI compiles them with compactc 0.36.1 and 0.37.0.
// Entry text and snippet source are rendered with textContent /
// createElement only, so catalogue content can never inject markup.

import { BROWSER_DATA } from "./src/browser-data.mjs?v=5";
import { COSTS } from "./src/costs.mjs?v=5";

const REPO = "https://github.com/Kshot3000/Midnight-Dapps-Sites-Research/blob/main/";
const CATEGORIES = [
  ["A", "Foundations"],
  ["B", "Privacy"],
  ["C", "Tokens"],
  ["D", "Cryptography"],
  ["E", "Combined patterns"],
  ["GAP", "Our own designs, no official example"],
];
const entries = BROWSER_DATA.entries;
let downloadUrl = null;
const searchBox = document.querySelector("#snippet-search");
const categoryBox = document.querySelector("#category-filter");
const listBox = document.querySelector("#snippet-list");
const emptyBox = document.querySelector("#results-empty");
const countBox = document.querySelector("#result-count");
const titleBox = document.querySelector("#detail-title");
const metaBox = document.querySelector("#detail-meta");
const invariantBox = document.querySelector("#detail-invariant");
const featuresBox = document.querySelector("#detail-features");
const privacyBox = document.querySelector("#detail-privacy");
const trapsBox = document.querySelector("#detail-traps");
const actionsBox = document.querySelector("#source-actions");
const costBox = document.querySelector("#detail-cost");
const circuitsBox = document.querySelector("#detail-circuits");
const copyButton = document.querySelector("#copy-source");
const downloadLink = document.querySelector("#download-source");
const copyStatus = document.querySelector("#copy-status");
const sourceBox = document.querySelector("#detail-source");
const noteBox = document.querySelector("#detail-note");

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

const categoryOf = (entry) => entry.id.match(/^[A-Z]+/)[0];

// Card text uses `code`, **bold**, *emphasis* and [links](https://…). Build those as
// elements; everything else stays plain text.
function richText(node, text) {
  node.replaceChildren();
  text = text.replace(/^[a-z](?=[a-z]* )/, (c) => c.toUpperCase());
  let last = 0;
  for (const m of text.matchAll(/`([^`]+)`|\*\*([^*]+)\*\*|\[([^\]]+)\]\((https:\/\/[^)\s]+)\)|\*(\w[^*`]*\w|\w)\*/g)) {
    node.append(text.slice(last, m.index));
    if (m[1] !== undefined) node.append(el("code", null, m[1]));
    else if (m[2] !== undefined) node.append(el("strong", null, m[2]));
    else if (m[5] !== undefined) node.append(el("em", null, m[5]));
    else {
      const link = el("a", null, m[3]);
      link.href = m[4];
      node.append(link);
    }
    last = m.index + m[0].length;
  }
  node.append(text.slice(last));
}

// Cards number their points inline: "(1) … (2) …" or "(a) … (b) …".
function points(text) {
  const parts = [];
  let rest = text;
  const labels = text.includes("(1) ") ? ["1", "2", "3", "4", "5", "6", "7", "8", "9"] : ["a", "b", "c", "d", "e", "f"];
  for (const label of labels) {
    const at = rest.indexOf(`(${label}) `);
    if (at < 0) break;
    parts.push(rest.slice(0, at));
    rest = rest.slice(at + 4);
  }
  return [...parts, rest].map((part) => part.trim()).filter(Boolean);
}

function fillList(list, items) {
  list.replaceChildren(...items.map((item) => {
    const li = el("li");
    richText(li, item);
    return li;
  }));
}

function matches(entry, query) {
  if (!query) return true;
  const q = query.toLowerCase();
  return [entry.id, entry.title, entry.category, entry.status, entry.invariant, entry.features, entry.privacy, entry.traps]
    .join(" ")
    .toLowerCase()
    .includes(q);
}

function visibleEntries() {
  const category = categoryBox.value;
  return entries.filter(
    (entry) =>
      (category === "all" || categoryOf(entry) === category) &&
      matches(entry, searchBox.value.trim()),
  );
}

function showDetail(entry) {
  titleBox.parentElement.dataset.kind = categoryOf(entry);
  titleBox.textContent = `${entry.id} — ${entry.title.replaceAll("`", "")}`;
  metaBox.textContent = `${entry.category} · status: ${entry.status} · `;
  const card = el("a", null, "full notes and sources");
  card.href = REPO + entry.cardPath;
  metaBox.append(card);
  richText(invariantBox, entry.invariant);
  fillList(privacyBox, entry.privacy.split(" · "));
  fillList(trapsBox, points(entry.traps));
  richText(featuresBox, entry.features);
  const circuits = COSTS.patterns[entry.id] ?? [];
  costBox.hidden = circuits.length === 0;
  fillList(circuitsBox, circuits.map(({ name, k, rows }) => `\`${name}\` takes ${rows.toLocaleString("en-US")} rows, in a table of 2^${k}.`));
  copyStatus.textContent = "";
  actionsBox.hidden = entry.source === null;
  if (downloadUrl) URL.revokeObjectURL(downloadUrl);
  downloadUrl = null;
  if (entry.source !== null) {
    sourceBox.textContent = entry.source;
    downloadUrl = URL.createObjectURL(new Blob([entry.source], { type: "text/plain" }));
    downloadLink.href = downloadUrl;
    downloadLink.download = `${entry.slug}.compact`;
    noteBox.textContent = "Compiles with compactc 0.36.1 and 0.37.0 (checked without building proving keys). A starting point — not a deployed or audited contract.";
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
    const item = el("button", "snippet-item", `${entry.id} · ${entry.title.replaceAll("`", "")}`);
    item.type = "button";
    item.dataset.entryId = entry.id;
    item.dataset.kind = categoryOf(entry);
    item.addEventListener("click", () => showDetail(entry));
    listBox.append(item);
  }
  emptyBox.hidden = visible.length > 0;
  countBox.textContent = `${visible.length} of ${entries.length} patterns`;
  if (visible.length > 0) showDetail(visible[0]);
}

for (const [id, name] of CATEGORIES) {
  const option = el("option", null, `${id} · ${name}`);
  option.value = id;
  categoryBox.append(option);
}
copyButton.addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(sourceBox.textContent);
    copyStatus.textContent = "Copied.";
  } catch {
    copyStatus.textContent = "Your browser blocked copying. Use Download file instead.";
  }
});
searchBox.addEventListener("input", render);
categoryBox.addEventListener("change", render);
render();
