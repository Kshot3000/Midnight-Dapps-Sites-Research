import { BuildError, readBuild } from "./build.mjs";
import { ChainError, INDEXERS, decodeState, fetchState, parseHex } from "./chain.mjs";
import { STATUS_TEXT, checkControl, checkUpgrade, headline, historyText, upgradeCode } from "./check.mjs";
import { loadControlExample, loadExample } from "./examples.mjs";

const $ = (id) => document.getElementById(id);
const loadRuntime = () => import("@midnightntwrk/onchain-runtime-v4");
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

async function readChain() {
  const source = $("source").value;
  if (source === "none") return null;
  const bytes = source === "paste"
    ? parseHex($("state").value)
    : (await fetchState({ url: source === "custom" ? $("indexer").value : INDEXERS[source], address: $("address").value })).bytes;
  return decodeState(await loadRuntime(), bytes);
}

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

function reveal(notes) {
  items($("note-list"), notes);
  $("notes").hidden = !notes.length;
  $("result").hidden = false;
  $("result").focus({ preventScroll: true });
  $("result").scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
}

function showControl(result, { about } = {}) {
  showAnswer({ ...result, about });
  showAuthority(result.authority);
  $("compared").hidden = true;
  $("code").hidden = true;
  $("callable").hidden = false;
  $("callable-text").textContent = result.circuits.length ? result.circuits.join(", ") : "None. No circuit has a key on chain.";
  reveal(result.notes);
}

function show(result, { address, about } = {}) {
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
  reveal(result.notes);
}

async function run(work) {
  const buttons = document.querySelectorAll(".primary, .second, [data-example], #control-example");
  clearError();
  $("result").hidden = true;
  for (const button of buttons) button.disabled = true;
  try { await work(); } catch (error) { showError(error); } finally { for (const button of buttons) button.disabled = false; }
}

$("form").addEventListener("submit", (event) => {
  event.preventDefault();
  run(async () => {
    if (!builds.next) throw new BuildError("Choose the new build first.");
    if (!builds.previous && $("source").value === "none") throw new BuildError("Add the deployed build, or pick where to read the contract on chain.");
    const usesAddress = ["preview", "custom"].includes($("source").value);
    show(checkUpgrade({ ...builds, chain: await readChain() }), { address: usesAddress ? $("address").value.trim() : undefined });
  });
});
$("control").addEventListener("click", () => run(async () => {
  const chain = await readChain();
  if (!chain) {
    $("source").focus();
    throw new ChainError("Pick where to read the contract on chain first.");
  }
  showControl(checkControl(chain));
}));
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
