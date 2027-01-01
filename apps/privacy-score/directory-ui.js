// Directory page for the Privacy Score Directory (CLAUDE-SCORE-2).
// Everything runs locally in the page: the entries and scores are the
// same src/directory.mjs + src/score.mjs the node tests exercise,
// imported as ES modules. No fetch, no wallet, no network.
// Entry text is rendered with textContent / createElement only, so an
// entry can never inject markup into the page.

import { DIRECTORY } from "./src/directory.mjs";
import { provesHeading, scoreDirectory, scoreEntry } from "./src/score.mjs";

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

// --- The windows ---

const still = matchMedia("(prefers-reduced-motion: reduce)");
const SVG = "http://www.w3.org/2000/svg";
const COATS = ["#d9343a", "#ffcf4a", "#fff3dc", "#14808a", "#9fd8c4", "#c9527a"], SKINS = ["#8a5433", "#f0c5a0", "#5d3622", "#c98560"];
const HAIR = ["#2a1030", "#4a2513", "#c9682f", "#1a1420"], DOORS = ["#5b2b9a", "#1f5fb5", "#2a8a55", "#d08a1c", "#a3327a"];

function shape(parent, tag, attributes) {
  const node = document.createElementNS(SVG, tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  parent.append(node);
  return node;
}

// Someone at home, a cupboard and sometimes a plant. The same number always
// gives the same room.
function room(n) {
  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("viewBox", "0 0 100 116");
  svg.setAttribute("preserveAspectRatio", "xMidYMax slice");
  const pick = (list, by) => list[(n * by + (n >> 2)) % list.length], left = n % 3 !== 1;
  shape(svg, "rect", { width: 100, height: 116, fill: "#a83f68" });
  shape(svg, "rect", { y: 104, width: 100, height: 12, fill: "#7d2a50" });
  shape(svg, "rect", { x: left ? 70 : 6, y: 46, width: 24, height: 60, rx: 1.5, fill: pick(DOORS, 3) });
  shape(svg, "circle", { cx: left ? 74 : 26, cy: 76, r: 1.5, fill: "#fff3dc" });
  const who = shape(svg, "g", { class: "who" }), x = left ? 36 : 62;
  shape(who, "rect", { x: x - 14, y: 79, width: 28, height: 60, rx: 13, fill: pick(COATS, 1) });
  shape(who, "circle", { cx: x, cy: 67, r: 12.5, fill: pick(SKINS, 1) });
  shape(who, "path", { d: `M${x - 13.5} 67a13.5 13.5 0 0 1 27 0q-6-6-13.5-6t-13.5 6z`, fill: pick(HAIR, 3) });
  for (const side of [-4.5, 4.5]) shape(who, "circle", { class: "eye", cx: x + side, cy: 68.5, r: 1.5, fill: "#2a1030" });
  if (n % 2) {
    const px = left ? 62 : 34;
    for (const turn of [-38, -14, 14, 38]) shape(svg, "ellipse", { cx: px, cy: 88, rx: 3, ry: 10, fill: "#14808a", transform: `rotate(${turn} ${px} 99)` });
    shape(svg, "path", { d: `M${px - 7} 97h14l-2 13h-10z`, fill: "#d9343a" });
  }
  return svg;
}

function pane(n, score) {
  const box = el("span", "pane");
  box.style.setProperty("--down", `${score}%`);
  box.append(room(n), el("span", "blind"));
  return box;
}

const gradeTag = ({ grade, score }) => el("span", `grade grade-${grade.toLowerCase()}`, `${grade} · ${score}`);

// "Hands data off-chain (−15): your pay" → one step with its cost.
function stepsOf(findings) {
  return findings.map((text) => /^(.+?) \(−(\d+)\)( — sensitive)?: (.+)$/.exec(text)).filter(Boolean)
    .map(([, what, cost, sensitive = "", item]) => ({ what: what + sensitive, cost: Number(cost), item }));
}

function stepItem({ what, cost, item }) {
  const row = el("li");
  const words = el("span");
  words.append(el("strong", null, what), ` ${item}`);
  row.append(el("b", null, `−${cost}`), words);
  return row;
}

// The blind starts right down and goes up a notch for each thing given away.
let telling = 0;
async function tell(box, view, badge, rows, costs) {
  const turn = ++telling, wait = (ms) => new Promise((done) => setTimeout(done, ms));
  if (still.matches || costs.length === 0) return;
  const final = { text: badge.textContent, name: badge.className };
  let score = 100;
  view.style.setProperty("--down", "100%");
  badge.textContent = "100";
  badge.className = "grade";
  for (const row of rows) row.classList.add("waits");
  for (let i = 0; i < costs.length; i++) {
    await wait(i ? 480 : 700);
    if (turn !== telling || box.hidden) break;
    score = Math.max(0, score - costs[i]);
    view.style.setProperty("--down", `${score}%`);
    badge.textContent = String(score);
    rows[i].classList.remove("waits");
  }
  for (const row of rows) row.classList.remove("waits");
  badge.textContent = final.text;
  badge.className = final.name;
  view.style.setProperty("--down", `${costs.reduce((left, cost) => Math.max(0, left - cost), 100)}%`);
}

function renderCard({ entry, result }, n) {
  const card = el("article", "entry-card");
  card.dataset.network = entry.network;
  card.dataset.entryId = entry.id;

  const flat = el("button", "flat");
  flat.type = "button";
  flat.style.setProperty("--n", n);
  flat.setAttribute("aria-expanded", "false");
  const plate = el("span", "plate");
  plate.append(el("span", "plate-name", entry.name), gradeTag(result));
  flat.append(pane(n, result.score), el("span", "sill"), plate);

  const inside = el("div", "inside");
  inside.hidden = true;
  inside.id = `inside-${entry.id}`;
  flat.setAttribute("aria-controls", inside.id);
  const view = pane(n, result.score), badge = gradeTag(result), big = el("div", "big-window");
  big.append(view, el("span", "sill"), badge);

  const about = el("div", "about");
  about.append(el("h3", null, entry.name), el("p", "network-label", entry.network), el("p", "card-summary", entry.summary));
  const links = el("div", "card-links");
  if (entry.page) links.append(link("button button-primary", entry.page, "Open the app", entry.name));
  links.append(link(null, `${REPO}/blob/main/${entry.evidence}`, "Read what this is based on", entry.name));
  about.append(links);

  const why = el("div", "why");
  const steps = stepsOf(result.findings), list = el("ol", "steps"), rows = steps.map(stepItem);
  list.append(...rows);
  why.append(el("h4", null, steps.length ? "What it gives away" : "Gives nothing away"), list);
  why.append(
    listSection("Behind the blind", entry.keepsPrivate, "Nothing declared private."),
    listSection(provesHeading(entry), entry.proves, "No zero-knowledge proofs declared."),
    el("p", "evidence-line", `Self-assessed from ${entry.evidence} · App: ${entry.appPath}`),
  );

  const close = el("button", "close", "Close");
  close.type = "button";
  close.setAttribute("aria-label", `Close ${entry.name}`);
  inside.append(big, about, why, close);

  const show = (open) => {
    inside.hidden = !open;
    flat.setAttribute("aria-expanded", String(open));
  };
  flat.addEventListener("click", () => {
    const open = inside.hidden;
    for (const other of cardsBox.querySelectorAll('.flat[aria-expanded="true"]')) other.dispatchEvent(new Event("shut"));
    if (!open) return;
    show(true);
    inside.scrollIntoView({ block: "nearest", behavior: still.matches ? "auto" : "smooth" });
    tell(inside, view, badge, rows, steps.map((step) => step.cost));
  });
  flat.addEventListener("shut", () => show(false));
  const shut = () => { show(false); flat.focus(); };
  close.addEventListener("click", shut);
  inside.addEventListener("keydown", (event) => { if (event.key === "Escape") shut(); });
  card.append(flat, inside);
  return card;
}

function frontDoor() {
  const door = el("a", "door");
  door.href = "#rubric";
  door.append(el("span", "awning"), el("span", "leaf"), el("span", "plate", "What would yours get?"));
  return door;
}

function render() {
  const network = filter.value;
  const visible = network === "all" ? scored : scored.filter(({ entry }) => entry.network === network);
  const cards = visible.map((one) => renderCard(one, scored.indexOf(one)));
  // The front door is in the middle of the bottom floor.
  if (network === "all") cards.splice(-2, 0, frontDoor());
  cardsBox.replaceChildren(...cards);
  emptyBox.hidden = visible.length > 0;
  countBox.textContent = `Showing ${visible.length} of ${scored.length} entries`;
}

// --- Score your own ---

const DOES = [
  ["collectsOffChain", "Sends data to a server", "Someone else may be able to read it."],
  ["sensitive", "Publishes something personal", "Anyone can look it up, for good."],
  ["open", "Publishes something harmless", "A winning price, or a code that says nothing."],
  ["proves", "Proves a fact without showing it", "Costs nothing."],
];
const yours = [];
const tally = document.querySelector("#tally"), yoursSteps = document.querySelector("#yours-steps"), clear = document.querySelector("#yours-clear");
const yoursPane = pane(17, 100);
document.querySelector("#yours-window").append(yoursPane, el("span", "sill"));

function scoreYours() {
  const of = (kind) => yours.filter((one) => one === kind).map(() => "yours");
  return scoreEntry({
    id: "yours", name: "Yours", appPath: "yours", evidence: "yours", summary: "yours", network: "local-only", keepsPrivate: [],
    collectsOffChain: of("collectsOffChain"), proves: of("proves"),
    shares: [...of("sensitive").map((item) => ({ item, sensitive: true })), ...of("open").map((item) => ({ item, sensitive: false }))],
  });
}

// What one more of these would take off, asked of the scorer itself.
const costOf = (kind) => { yours.push(kind); const { score } = scoreYours(); yours.pop(); return scoreYours().score - score; };

function renderYours() {
  const { score, grade } = scoreYours();
  yoursPane.style.setProperty("--down", `${score}%`);
  tally.replaceChildren(el("b", null, String(score)), ` Grade ${grade}. ${score === 100 ? "Nobody can see in." : score === 0 ? "The blind can't go any higher." : `${score}% of the window is covered.`}`);
  yoursSteps.replaceChildren(...yours.map((kind) => {
    const row = el("li");
    row.append(el("b", null, COSTS[kind] ? `−${COSTS[kind]}` : "0"), el("span", null, DOES.find(([id]) => id === kind)[1]));
    return row;
  }));
  clear.hidden = yours.length === 0;
}

const COSTS = Object.fromEntries(DOES.map(([kind]) => [kind, costOf(kind)]));
for (const [kind, title, hint] of DOES) {
  const button = el("button", "does-one");
  button.type = "button";
  button.append(el("strong", null, title), el("span", null, hint), el("b", null, COSTS[kind] ? `−${COSTS[kind]}` : "0"));
  button.addEventListener("click", () => { if (yours.length < 12) { yours.push(kind); renderYours(); } });
  document.querySelector("#does").append(button);
}
clear.addEventListener("click", () => { yours.length = 0; renderYours(); document.querySelector("#does button").focus(); });
renderYours();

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

// The blinds come down when the house comes into view.
new IntersectionObserver((seen, watch) => {
  if (!seen.some((one) => one.isIntersecting)) return;
  cardsBox.classList.add("down");
  watch.disconnect();
}, { rootMargin: "0px 0px -25%" }).observe(cardsBox);
