// Directory page for the Privacy Score Directory (CLAUDE-SCORE-2).
// Everything runs locally in the page: the entries and scores are the
// same src/directory.mjs + src/score.mjs the node tests exercise,
// imported as ES modules. No fetch, no wallet, no network.
// Entry text is rendered with textContent / createElement only, so an
// entry can never inject markup into the page.

import { DIRECTORY } from "./src/directory.mjs";
import { provesHeading, scoreDirectory } from "./src/score.mjs";

const REPO = "https://github.com/Kshot3000/Midnight-Dapps-Sites-Research";
const scored = scoreDirectory(DIRECTORY);
const filter = document.querySelector("#network-filter");
const cardsBox = document.querySelector("#directory-cards");
const emptyBox = document.querySelector("#results-empty");
const countBox = document.querySelector("#result-count");

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function link(className, href, text, appName) {
  const node = el("a", className, text);
  node.href = href;
  node.setAttribute("aria-label", `${text}: ${appName}`);
  return node;
}

function listSection(title, items, emptyText) {
  const section = el("div", "card-section");
  section.append(el("h4", null, title));
  const list = el("ul");
  for (const text of items.length > 0 ? items : [emptyText]) {
    list.append(el("li", null, text));
  }
  section.append(list);
  return section;
}

function renderCard({ entry, result }) {
  const card = el("article", "entry-card");
  card.dataset.network = entry.network;
  card.dataset.entryId = entry.id;

  // A window whose blind is down as far as the score.
  const view = el("div", "window");
  const blind = el("span", "blind");
  blind.style.height = `${result.score}%`;
  view.append(blind, el("span", `grade grade-${result.grade.toLowerCase()}`, `${result.grade} · ${result.score}`));
  card.append(view);

  const about = el("div", "card-about");
  about.append(el("h3", null, entry.name), el("p", "network-label", entry.network), el("p", "card-summary", entry.summary));
  card.append(about);

  const lists = el("div", "card-lists");
  lists.append(
    listSection("Shares publicly", entry.shares.map((s) => `${s.item}${s.sensitive ? " (sensitive)" : ""}`), "Nothing declared public."),
    listSection("Hands off-chain", entry.collectsOffChain, "Nothing handed to a server or operator off-chain."),
    listSection(provesHeading(entry), entry.proves, "No zero-knowledge proofs declared."),
    listSection("Keeps private", entry.keepsPrivate, "Nothing declared private."),
  );
  card.append(lists);

  const findings = el("details", "card-section");
  findings.append(el("summary", null, "Why this score"));
  const findingList = el("ul");
  for (const text of result.findings) findingList.append(el("li", null, text));
  findings.append(findingList);
  about.append(findings);

  const links = el("div", "card-links");
  if (entry.page) links.append(link("button", entry.page, "Open the app", entry.name));
  links.append(link(null, `${REPO}/blob/main/${entry.evidence}`, "Read what this is based on", entry.name));
  about.append(links);

  about.append(el("p", "evidence-line", `Self-assessed from ${entry.evidence} · App: ${entry.appPath}`));
  return card;
}

function render() {
  const network = filter.value;
  const visible = network === "all" ? scored : scored.filter(({ entry }) => entry.network === network);
  cardsBox.replaceChildren(...visible.map(renderCard));
  emptyBox.hidden = visible.length > 0;
  countBox.textContent = `Showing ${visible.length} of ${scored.length} entries`;
}

const allOption = el("option", null, "All networks");
allOption.value = "all";
filter.append(allOption);
for (const network of [...new Set(DIRECTORY.map((entry) => entry.network))]) {
  const option = el("option", null, network);
  option.value = network;
  filter.append(option);
}
filter.addEventListener("change", render);
render();
