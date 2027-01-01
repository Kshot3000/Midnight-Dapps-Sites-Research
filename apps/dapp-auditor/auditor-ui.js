// Paste-in UI for the "What Does This dApp See?" auditor (CLAUDE-AUDIT-2).
// Everything runs locally in the page: the analyser is the same
// src/auditor.mjs the node tests exercise, imported as an ES module.
// No fetch, no wallet, no network — pasted source never leaves the page.
// Report items are rendered with textContent only, so contract source
// can never inject markup into the report.

import { auditContract, headline, LIBRARY_NOTE, reportLines } from "./src/auditor.mjs";
import { findContracts, findLibraries } from "./src/program.mjs";
import { CLEAN_SAMPLE, LEAKY_SAMPLE, TWO_FILE_SAMPLE, FAKE_OWNER_SAMPLE } from "./src/samples.mjs";

const form = document.querySelector("#auditor-form");
const nameInput = document.querySelector("#contract-name");
const sourceInput = document.querySelector("#contract-source");
const errorBox = document.querySelector("#form-error");
const resultsBox = document.querySelector("#results");
const resultsEmpty = document.querySelector("#results-empty");
const reportName = document.querySelector("#report-name");
const verdict = document.querySelector("#verdict");
const libraryNote = document.querySelector("#library-note");
const filesReadLine = document.querySelector("#files-read");
const fileInput = document.querySelector("#file-input");
const folderInput = document.querySelector("#folder-input");
const filesStatus = document.querySelector("#files-status");
const filesList = document.querySelector("#files-list");
const clearButton = document.querySelector("#clear-files");
const contractChoice = document.querySelector("#contract-choice");
const contractPick = document.querySelector("#contract-pick");

const files = new Map(); // path → source
let loadedText = ""; // what this page last put in the box, to spot the user's own text

function fillList(id, rows) {
  const list = document.querySelector(id);
  list.replaceChildren();
  for (const text of rows) {
    const li = document.createElement("li");
    li.textContent = text;
    list.append(li);
  }
}

function setContract(name, source, path = "") {
  nameInput.value = name;
  sourceInput.value = source;
  loadedText = sourceInput.value;
  contractPick.value = path;
  errorBox.hidden = true;
}

function showFiles() {
  const list = [...files].map(([path, source]) => ({ path, source }));
  fillList("#files-list", files.keys());
  filesList.hidden = clearButton.hidden = files.size === 0;
  filesStatus.textContent = files.size === 0 ? "" : `${files.size} ${files.size === 1 ? "file" : "files"} added.`;
  const picked = contractPick.value;
  const contracts = findContracts(list).map((f) => f.path);
  const libraries = findLibraries(list).map((f) => f.path);
  const choices = [...contracts, ...libraries];
  contractPick.replaceChildren(
    new Option("The text in the box above", ""),
    ...contracts.map((path) => new Option(path, path)),
    ...libraries.map((path) => new Option(`${path} (made to be imported)`, path)),
  );
  contractPick.value = choices.includes(picked) ? picked : "";
  contractChoice.hidden = choices.length === 0;
  return { contracts, libraries };
}

function openContract(path) {
  setContract(path.split("/").at(-1), files.get(path), path);
}

async function addFiles(input) {
  const chosen = [...input.files].filter((f) => f.name.endsWith(".compact"));
  let added;
  try {
    added = await Promise.all(chosen.map(async (f) => [f.webkitRelativePath || f.name, await f.text()]));
  } catch {
    filesStatus.textContent = "Those files could not be read. Try choosing them again.";
    return;
  } finally {
    input.value = ""; // so choosing the same file again counts as a change
  }
  if (added.length === 0) {
    filesStatus.textContent = "No .compact files found there.";
    return;
  }
  for (const [path, source] of added) files.set(path, source);
  const { contracts, libraries } = showFiles();
  // Open a chosen contract, unless that would replace something typed or pasted.
  // A library file is opened only into an empty box: it is usually added for
  // the contract that is already there.
  const firstOf = (paths) => paths.find((path) => added.some(([p]) => p === path));
  const isEmpty = sourceInput.value.trim() === "";
  const first = (isEmpty || sourceInput.value === loadedText ? firstOf(contracts) : undefined)
    ?? (isEmpty ? firstOf(libraries) : undefined);
  if (first) openContract(first);
}

function loadSample(sample) {
  for (const { path, source } of sample.files ?? []) files.set(path, source);
  if (sample.files) showFiles();
  setContract(sample.name, sample.source);
  form.requestSubmit();
}

document.querySelector("#load-clean").addEventListener("click", () => loadSample(CLEAN_SAMPLE));
document.querySelector("#load-leaky").addEventListener("click", () => loadSample(LEAKY_SAMPLE));
document.querySelector("#load-two-file").addEventListener("click", () => loadSample(TWO_FILE_SAMPLE));
document.querySelector("#load-fake-owner").addEventListener("click", () => loadSample(FAKE_OWNER_SAMPLE));
document.querySelector("#add-files").addEventListener("click", () => fileInput.click());
document.querySelector("#add-folder").addEventListener("click", () => folderInput.click());
for (const input of [fileInput, folderInput]) input.addEventListener("change", () => addFiles(input));
clearButton.addEventListener("click", () => {
  files.clear();
  showFiles();
  document.querySelector("#add-files").focus();
});
contractPick.addEventListener("change", () => { if (contractPick.value) openContract(contractPick.value); });

// The belt is for show: each parcel is one line of the report, and the number
// on a bin goes up when its parcel lands. The lists below are the report.
const still = matchMedia("(prefers-reduced-motion: reduce)");
const belt = document.querySelector("#belt"), bins = [...document.querySelectorAll("#bins .bin")];
const KINDS = ["warns", "shares", "proves", "keeps"];
const NOTHING = /^(Nothing found|No assert|No witness|None of the checked)/;
let ride = 0;

function tag(text) {
  return (/^\[([^\]]+)\]/.exec(text) ?? /^Input (\S+)/.exec(text) ?? /^Circuit (\S+)/.exec(text) ?? /^(?:Ledger field|Disclosed value|Witness): (.+)/.exec(text) ?? [, text])[1];
}

function runBelt(lines) {
  const sorted = [lines.warnings, lines.share, lines.prove, lines.keepPrivate].map((rows) => rows.filter((row) => !NOTHING.test(row)));
  const turn = ++ride, holder = belt.querySelector(".parcels"), landed = [0, 0, 0, 0];
  const count = (bin, value) => { bins[bin].querySelector("b").textContent = value; bins[bin].classList.toggle("has", value > 0); };
  holder.replaceChildren();
  belt.classList.toggle("alarm", false);
  if (still.matches) {
    sorted.forEach((rows, bin) => count(bin, rows.length));
    belt.classList.toggle("alarm", sorted[0].length > 0);
    return;
  }
  KINDS.forEach((_, bin) => count(bin, 0));
  // Deal them out one of each kind at a time, so the belt is mixed.
  const queue = [];
  for (let i = 0; queue.length < sorted.flat().length; i++) sorted.forEach((rows, bin) => { if (rows[i]) queue.push([bin, rows[i]]); });
  const width = belt.clientWidth, height = belt.clientHeight, size = Math.min(132, width * .26), scan = -size * .55;
  queue.forEach(([bin, text], i) => {
    const parcel = document.createElement("div");
    parcel.className = "parcel";
    parcel.style.width = `${size}px`;
    parcel.textContent = tag(text);
    holder.append(parcel);
    const target = (bin + .5) * width / 4 - size / 2, start = -size * 2 - 30;
    const delay = i * Math.max(150, 420 - queue.length * 14), speed = Math.max(.5, width / 1500);
    const trip = parcel.animate([{ transform: `translateX(${start}px)` }, { transform: `translateX(${target}px)` }], { duration: (target - start) / speed, delay, fill: "both" });
    const sort = setTimeout(() => {
      if (turn !== ride) return;
      parcel.classList.add(KINDS[bin]);
      if (bin === 0) belt.classList.add("alarm");
    }, delay + (scan - start) / speed);
    trip.finished.then(async () => {
      await parcel.animate([{ transform: `translate(${target}px, 0)` }, { transform: `translate(${target}px, ${height * .62}px) rotate(${bin % 2 ? 7 : -7}deg)`, opacity: 1, offset: .9 }, { transform: `translate(${target}px, ${height * .66}px)`, opacity: 0 }], { duration: 420, easing: "ease-in", fill: "forwards" }).finished;
      parcel.remove();
      if (turn === ride) count(bin, ++landed[bin]);
    }).catch(() => clearTimeout(sort)); // another contract went on the belt
  });
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  const typed = Boolean(event.submitter); // the button under their own code, not a sample
  const name = nameInput.value.trim() || "contract";
  let report;
  try {
    report = auditContract(sourceInput.value, name, {
      files: [...files].map(([path, source]) => ({ path, source })),
      path: contractPick.value,
    });
  } catch (error) {
    errorBox.textContent = `Nothing to audit yet: ${error.message}. Paste a contract's source first.`;
    errorBox.hidden = false;
    resultsBox.hidden = true;
    resultsEmpty.hidden = false;
    return;
  }
  errorBox.hidden = true;

  reportName.textContent = report.name;
  verdict.textContent = headline(report);
  libraryNote.hidden = !report.library;
  libraryNote.textContent = report.library ? LIBRARY_NOTE : "";
  filesReadLine.hidden = report.filesRead.length === 0;
  filesReadLine.textContent = `Imported files read too: ${report.filesRead.join(", ")}`;
  const lines = reportLines(report);
  fillList("#warning-list", lines.warnings);
  fillList("#share-list", lines.share);
  fillList("#prove-list", lines.prove);
  fillList("#private-list", lines.keepPrivate);

  resultsEmpty.hidden = true;
  resultsBox.hidden = false;
  if (typed) document.querySelector("#auditor").scrollIntoView({ behavior: still.matches ? "auto" : "smooth" });
  else if (document.querySelector("#bins").getBoundingClientRect().bottom > innerHeight) document.querySelector("#bins").scrollIntoView({ block: "end", behavior: still.matches ? "auto" : "smooth" });
  runBelt(lines);
});
