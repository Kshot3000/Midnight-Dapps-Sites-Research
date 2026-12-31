// Paste-in UI for the "What Does This dApp See?" auditor (CLAUDE-AUDIT-2).
// Everything runs locally in the page: the analyser is the same
// src/auditor.mjs the node tests exercise, imported as an ES module.
// No fetch, no wallet, no network — pasted source never leaves the page.
// Report items are rendered with textContent only, so contract source
// can never inject markup into the report.

import { auditContract, headline, reportLines } from "./src/auditor.mjs";
import { findContracts } from "./src/program.mjs";
import { CLEAN_SAMPLE, LEAKY_SAMPLE, TWO_FILE_SAMPLE, FAKE_OWNER_SAMPLE } from "./src/samples.mjs";

const form = document.querySelector("#auditor-form");
const nameInput = document.querySelector("#contract-name");
const sourceInput = document.querySelector("#contract-source");
const errorBox = document.querySelector("#form-error");
const resultsBox = document.querySelector("#results");
const resultsEmpty = document.querySelector("#results-empty");
const reportName = document.querySelector("#report-name");
const verdict = document.querySelector("#verdict");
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
  contractPick.replaceChildren(new Option("The text in the box above", ""), ...contracts.map((path) => new Option(path, path)));
  contractPick.value = contracts.includes(picked) ? picked : "";
  contractChoice.hidden = contracts.length === 0;
  return contracts;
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
  const contracts = showFiles();
  // Open a chosen contract, unless that would replace something typed or pasted.
  const first = contracts.find((path) => added.some(([p]) => p === path));
  if (first && (sourceInput.value.trim() === "" || sourceInput.value === loadedText)) openContract(first);
}

function loadSample(sample) {
  for (const { path, source } of sample.files ?? []) files.set(path, source);
  if (sample.files) showFiles();
  setContract(sample.name, sample.source);
  sourceInput.focus();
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

form.addEventListener("submit", (event) => {
  event.preventDefault();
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
  filesReadLine.hidden = report.filesRead.length === 0;
  filesReadLine.textContent = `Imported files read too: ${report.filesRead.join(", ")}`;
  const lines = reportLines(report);
  fillList("#warning-list", lines.warnings);
  fillList("#share-list", lines.share);
  fillList("#prove-list", lines.prove);
  fillList("#private-list", lines.keepPrivate);

  resultsEmpty.hidden = true;
  resultsBox.hidden = false;
});
