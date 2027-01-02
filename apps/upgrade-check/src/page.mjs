import "@fontsource-variable/red-hat-display";
import "@fontsource-variable/red-hat-text";
import "@fontsource-variable/red-hat-mono";
import { createBench } from "./bench.mjs";
import { BuildError, readBuild } from "./build.mjs";
import { ChainError, INDEXERS, cleanAddress, decodeState, fetchState, parseHex } from "./chain.mjs";
import { STATUS_TEXT, checkControl, checkUpgrade, headline, historyText, upgradeCode } from "./check.mjs";
import { loadControlExample, loadExample } from "./examples.mjs";
import { compareLooks, readLook, takeLook } from "./watch.mjs";

// The scene in the opening is an extra. The page works the same without it.
if (document.documentElement.matches(".has-3d:not(.pictures)")) {
  import("./lock.mjs").then(({ openScene }) => openScene(document.getElementById("hero"))).catch((error) => {
    console.warn("The 3D opening did not start.", error);
    dispatchEvent(new Event("no-3d"));
  });
}

const $ = (id) => document.getElementById(id);
const loadRuntime = () => import("@midnightntwrk/onchain-runtime-v4");
const bench = createBench($("lock"));
const builds = { next: null, previous: null };
const TONE = { none: "good", update: "act", locked: "stop", layout: "stop", unchecked: "act", unsure: "act" };
const plural = (count, one) => `${count} ${one}${count === 1 ? "" : "s"}`;

function showError(error) {
  const expected = error instanceof BuildError || error instanceof ChainError;
  if (!expected) console.error(error);
  $("error").textContent = expected ? error.message : "Something went wrong while checking. The browser console has the details.";
  $("error").hidden = false;
}
const clearError = () => { $("error").hidden = true; };

// Choosing folders

const fromFile = (file, path) => ({ path, size: file.size, bytes: async () => new Uint8Array(await file.arrayBuffer()) });

async function fromEntry(entry, prefix = "") {
  const path = prefix + entry.name;
  if (entry.isFile) return [fromFile(await new Promise((resolve, reject) => entry.file(resolve, reject)), path)];
  const reader = entry.createReader();
  const files = [];
  // readEntries hands back a directory in batches, then an empty one.
  for (;;) {
    const batch = await new Promise((resolve, reject) => reader.readEntries(resolve, reject));
    if (!batch.length) return files;
    for (const child of batch) files.push(...await fromEntry(child, `${path}/`));
  }
}

const latest = { next: 0, previous: 0 };
async function takeFiles(which, getFiles) {
  const drop = document.querySelector(`[data-build="${which}"]`);
  const turn = (latest[which] += 1);
  clearError();
  let build = null;
  let failure = null;
  let files = [];
  try {
    files = await getFiles();
    build = await readBuild(files);
  } catch (error) { failure = error; }
  if (turn !== latest[which]) return;
  builds[which] = build;
  drop.classList.toggle("ready", Boolean(build));
  drop.querySelector(".drop-name").textContent = build ? files[0].path.split("/")[0] : "Choose or drop the compiled folder";
  drop.querySelector(".drop-detail").textContent = build
    ? `Toolchain ${build.compiler}, ${plural(Object.keys(build.circuits).length, "circuit")}`
    : "The folder with compiler, keys and zkir inside";
  if (failure) showError(failure);
}

for (const drop of document.querySelectorAll(".drop")) {
  const input = drop.querySelector("input");
  const which = drop.dataset.build;
  input.addEventListener("change", () => {
    const files = [...input.files].map((file) => fromFile(file, file.webkitRelativePath || file.name));
    input.value = ""; // so choosing the same folder after a recompile fires again
    if (files.length) takeFiles(which, async () => files);
  });
  for (const type of ["dragenter", "dragover"]) drop.addEventListener(type, (event) => { event.preventDefault(); drop.classList.add("over"); });
  for (const type of ["dragleave", "drop"]) drop.addEventListener(type, () => drop.classList.remove("over"));
  drop.addEventListener("drop", (event) => {
    event.preventDefault();
    const entries = [...event.dataTransfer.items].map((item) => item.webkitGetAsEntry?.()).filter(Boolean);
    if (entries.length) takeFiles(which, async () => (await Promise.all(entries.map((entry) => fromEntry(entry)))).flat());
  });
}

// Reading the chain

function syncSource() {
  for (const block of document.querySelectorAll("[data-for]")) block.hidden = !block.dataset.for.split(" ").includes($("source").value);
}
$("source").addEventListener("change", syncSource);
syncSource();

const lookUp = async ({ source, indexer, address }) =>
  decodeState(await loadRuntime(), (await fetchState({ url: source === "custom" ? indexer : INDEXERS[source], address })).bytes);

/** The contract the form points at, or null when it is not looked up by address. */
function place() {
  const source = $("source").value;
  if (!["preview", "custom"].includes(source)) return null;
  return { source, indexer: source === "custom" ? $("indexer").value.trim() : null, address: cleanAddress($("address").value) };
}

async function readChain(at = place()) {
  if (at) return lookUp(at);
  return $("source").value === "paste" ? decodeState(await loadRuntime(), parseHex($("state").value)) : null;
}

// Contracts saved in this browser

const STORE = "upgrade-check.saved";
const day = (iso) => new Date(iso).toLocaleDateString("en", { day: "numeric", month: "long", year: "numeric" });
const samePlace = (a, b) => a.source === b.source && a.indexer === b.indexer && a.address === b.address;

function readSaved() {
  let list;
  try { list = JSON.parse(localStorage.getItem(STORE)); } catch { return []; }
  if (!Array.isArray(list)) return [];
  return list.flatMap((entry) => {
    try {
      const look = readLook(entry.look);
      const custom = entry.source === "custom" && typeof entry.indexer === "string";
      if (!look.address || !(custom || Object.hasOwn(INDEXERS, entry.source))) return [];
      return [{ source: entry.source, indexer: custom ? entry.indexer : null, address: look.address, look }];
    } catch { return []; }
  });
}

function writeSaved(list) {
  try { localStorage.setItem(STORE, JSON.stringify(list.map(({ source, indexer, look }) => ({ source, indexer, look })))); }
  catch (cause) { throw new ChainError("This browser does not let the page keep anything, so the contract was not saved.", { cause }); }
}

const networkName = ({ source, indexer }) => (source === "preview" ? "Preview testnet" : URL.canParse(indexer) ? new URL(indexer).host : indexer);

function listSaved() {
  const saved = readSaved();
  $("saved").hidden = !saved.length;
  $("saved-list").replaceChildren(...saved.map((entry) => {
    const make = (tag, props) => Object.assign(document.createElement(tag), props);
    const row = make("li", {});
    const short = `${entry.address.slice(0, 8)}…${entry.address.slice(-6)}`;
    const about = make("div", {});
    const state = make("p", { className: "saved-state", textContent: `Saved ${day(entry.look.savedAt)}` });
    about.append(make("code", { textContent: short, title: entry.address }), make("span", { textContent: networkName(entry) }), state);
    const details = make("button", { type: "button", className: "link", textContent: "Show details", ariaLabel: `Show details of ${short}` });
    details.addEventListener("click", () => {
      $("source").value = entry.source;
      $("indexer").value = entry.indexer ?? "";
      $("address").value = entry.address;
      syncSource();
      run(async () => controlAt(entry));
    });
    const forget = make("button", { type: "button", className: "link", textContent: "Forget", ariaLabel: `Forget ${short}` });
    forget.addEventListener("click", () => {
      try { writeSaved(readSaved().filter((other) => !samePlace(other, entry))); } catch (error) { showError(error); }
      listSaved();
      if (shown && samePlace(shown.at, entry)) showSince(shown.at, shown.chain);
    });
    row.append(about, details, forget);
    return row;
  }));
  return saved;
}

async function checkSaved() {
  const rows = listSaved().map((entry, index) => ({ entry, state: $("saved-list").children[index].querySelector(".saved-state") }));
  for (const { state } of rows) state.textContent = "Checking…";
  for (const { entry, state } of rows) {
    try {
      const since = compareLooks(entry.look, takeLook(await lookUp(entry), entry), day(entry.look.savedAt));
      state.textContent = since.title;
      state.dataset.tone = since.tone;
    } catch (error) {
      if (!(error instanceof ChainError)) console.error(error);
      state.textContent = `Not checked. ${error instanceof ChainError ? error.message : "Something went wrong."}`;
      state.dataset.tone = "stop";
    }
  }
}
$("check-saved").addEventListener("click", () => run(checkSaved, { keepResult: true }));

// Showing the result

const items = (list, texts) => list.replaceChildren(...texts.map((text) => Object.assign(document.createElement("li"), { textContent: text })));

function showAnswer({ title, text, tone, about = "" }) {
  $("result").dataset.tone = tone;
  $("sample").textContent = about;
  $("sample").hidden = !about;
  $("verdict").textContent = title;
  $("verdict-text").textContent = text;
}

function showAuthority(authority) {
  $("authority").hidden = !authority;
  if (!authority) return;
  $("authority-text").textContent = authority.text;
  items($("committee"), authority.committee.map(({ tag, value }) => `${tag} ${value}`));
  $("counter").textContent = historyText(authority.counter);
}

let shown = null;
/** Compares the contract on show with the saved one, and offers to save it. */
function showSince(at, chain) {
  shown = at && { at, chain };
  const saved = at && readSaved().find((entry) => samePlace(entry, at));
  const since = saved && compareLooks(saved.look, takeLook(chain, at), day(saved.look.savedAt));
  $("since").hidden = !since;
  if (since) {
    $("since").dataset.tone = since.tone;
    $("since-title").textContent = since.title;
    $("since-text").textContent = since.text;
    items($("since-list"), since.changes);
  }
  $("answer-link").hidden = at?.source !== "preview";
  if (at) $("answer-link").href = `#contract=${at.address}`;
  $("save-row").hidden = !at || since?.outcome === "same";
  $("save").disabled = false;
  $("save").textContent = saved ? "Save how it is now" : "Save to check for changes later";
  $("save-hint").textContent = saved ? "Later checks will compare with this instead." : "Kept only in this browser.";
}
$("save").addEventListener("click", () => {
  const { at, chain } = shown;
  clearError();
  try {
    writeSaved([...readSaved().filter((entry) => !samePlace(entry, at)), { ...at, look: takeLook(chain, at) }]);
  } catch (error) { return showError(error); }
  listSaved();
  $("since").hidden = true;
  $("save-hint").textContent = "Saved. Come back and press “Check for changes”.";
  $("save").disabled = true;
});

function reveal(notes) {
  items($("note-list"), notes);
  $("notes").hidden = !notes.length;
  $("result").hidden = false;
  $("result").focus({ preventScroll: true });
  $("lock").scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
}

function showControl(result, { about, at = null, chain } = {}) {
  showSince(at, chain);
  showAnswer({ ...result, about });
  showAuthority(result.authority);
  $("compared").hidden = true;
  $("code").hidden = true;
  $("callable").hidden = false;
  $("callable-text").textContent = result.circuits.length ? result.circuits.join(", ") : "None. No circuit has a key on chain.";
  bench.hold(result.circuits, holders(result.authority));
  $("fit-row").hidden = true;
  reveal(result.notes);
}

/** Who can change the lock, as engraved on its case. */
function holders(authority) {
  if (!authority) return "Contract on chain, not checked";
  const { kind, committee } = authority;
  if (kind === "locked") return "Sealed. Nobody can change it";
  if (kind === "open") return "Anyone can change it";
  return `Can be changed by ${plural(committee.length, "key")} on file`;
}

let fitting = null;
function showLock(result) {
  const { steps, verdict, authority } = result;
  bench.turn(result.circuits, holders(authority));
  fitting = verdict === "update" ? `Done. After ${plural(steps.length, "maintenance transaction")} like these, the new build fits the same contract.`
    : verdict === "locked" ? "They won’t go in. Nobody holds a key that can change this contract." : null;
  $("fit-row").hidden = !fitting;
  $("fit").disabled = false;
  $("fit-said").textContent = "";
  fitting = fitting && { says: fitting, works: verdict === "update" };
}
$("fit").addEventListener("click", async () => {
  const now = fitting;
  $("fit").disabled = true;
  if (now.works) await bench.fit(); else bench.refuse();
  if (now === fitting) $("fit-said").textContent = now.says;
});

function show(result, { address, about } = {}) {
  showSince(null);
  const tone = result.verdict === "none" && !result.exact ? "act" : TONE[result.verdict];
  showAnswer({ ...headline(result), tone, about });
  $("compared").hidden = false;
  $("callable").hidden = true;

  $("circuits").replaceChildren(...result.circuits.map(({ name, status, now, next }) => {
    const row = document.createElement("tr");
    const cell = (tag, value, props = {}) => row.append(Object.assign(document.createElement(tag), { textContent: value, ...props }));
    cell("th", name, { scope: "row" });
    cell("td", STATUS_TEXT[status]);
    row.lastChild.dataset.tone = status === "same" || status === "likely-same" ? "good" : "act";
    for (const hash of [now, next]) cell("td", hash ? hash.slice(0, 12) : "None", { className: "key", title: hash ?? "" });
    return row;
  }));

  showAuthority(result.authority);
  const code = upgradeCode(result, address);
  $("code-text").textContent = code ?? "";
  $("code").hidden = !code;
  showLock(result);
  reveal(result.notes);
}

async function run(work, { keepResult = false } = {}) {
  const buttons = document.querySelectorAll(".primary:not(#fit), .second, [data-example], #control-example, #saved button");
  clearError();
  if (!keepResult) $("result").hidden = true;
  for (const button of buttons) button.disabled = true;
  try { await work(); } catch (error) { showError(error); } finally { for (const button of buttons) button.disabled = false; }
}

$("form").addEventListener("submit", (event) => {
  event.preventDefault();
  run(async () => {
    if (!builds.next) throw new BuildError("Choose the new build first.");
    if (!builds.previous && $("source").value === "none") throw new BuildError("Add the deployed build, or pick where to read the contract on chain.");
    const at = place();
    show(checkUpgrade({ ...builds, chain: await readChain(at) }), { address: at?.address });
  });
});
async function controlAt(at) {
  const chain = await readChain(at);
  if (!chain) {
    $("source").focus();
    throw new ChainError("Pick where to read the contract on chain first.");
  }
  showControl(checkControl(chain), { at, chain });
}
$("control").addEventListener("click", () => run(async () => controlAt(place())));
$("control-example").addEventListener("click", () => run(async () => {
  const { about, chain } = await loadControlExample(loadRuntime);
  showControl(checkControl(chain), { about });
}));
for (const button of document.querySelectorAll("[data-example]")) {
  button.addEventListener("click", () => run(async () => {
    const { about, ...input } = await loadExample(button.dataset.example, loadRuntime);
    show(checkUpgrade(input), { about });
  }));
}

for (const button of document.querySelectorAll("[data-copy]")) {
  const label = button.textContent;
  button.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText($(button.dataset.copy).textContent);
      button.textContent = "Copied";
      $("copied").textContent = "Copied";
    } catch {
      getSelection().selectAllChildren($(button.dataset.copy));
      button.textContent = "Selected, press copy";
    }
    setTimeout(() => { button.textContent = label; $("copied").textContent = ""; }, 2000);
  });
}

// A link to one answer: #contract=<address> shows who controls that contract on
// Preview. A link can't name another indexer, because that one could lie.
function openLink() {
  if (!location.hash.startsWith("#contract=")) return;
  $("source").value = "preview";
  $("address").value = location.hash.slice("#contract=".length);
  syncSource();
  $("check").scrollIntoView({ behavior: "instant" });
  run(async () => controlAt(place()));
}
addEventListener("hashchange", openLink);

bench.rest();
listSaved();
openLink();
