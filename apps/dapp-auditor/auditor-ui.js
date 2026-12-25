// Paste-in UI for the "What Does This dApp See?" auditor (CLAUDE-AUDIT-2).
// Everything runs locally in the page: the analyser is the same
// src/auditor.mjs the node tests exercise, imported as an ES module.
// No fetch, no wallet, no network — pasted source never leaves the page.
// Report items are rendered with textContent only, so contract source
// can never inject markup into the report.

import { auditContract, headline, reportLines } from "./src/auditor.mjs";
import { CLEAN_SAMPLE, LEAKY_SAMPLE } from "./src/samples.mjs";

const form = document.querySelector("#auditor-form");
const nameInput = document.querySelector("#contract-name");
const sourceInput = document.querySelector("#contract-source");
const errorBox = document.querySelector("#form-error");
const resultsBox = document.querySelector("#results");
const resultsEmpty = document.querySelector("#results-empty");
const reportName = document.querySelector("#report-name");
const verdict = document.querySelector("#verdict");

function fillList(id, rows) {
  const list = document.querySelector(id);
  list.replaceChildren();
  for (const text of rows) {
    const li = document.createElement("li");
    li.textContent = text;
    list.append(li);
  }
}

function loadSample(sample) {
  nameInput.value = sample.name;
  sourceInput.value = sample.source;
  errorBox.hidden = true;
  sourceInput.focus();
}

document.querySelector("#load-clean").addEventListener("click", () => loadSample(CLEAN_SAMPLE));
document.querySelector("#load-leaky").addEventListener("click", () => loadSample(LEAKY_SAMPLE));

form.addEventListener("submit", (event) => {
  event.preventDefault();
  const name = nameInput.value.trim() || "contract";
  let report;
  try {
    report = auditContract(sourceInput.value, name);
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
  const lines = reportLines(report);
  fillList("#warning-list", lines.warnings);
  fillList("#share-list", lines.share);
  fillList("#prove-list", lines.prove);
  fillList("#private-list", lines.keepPrivate);

  resultsEmpty.hidden = true;
  resultsBox.hidden = false;
});
