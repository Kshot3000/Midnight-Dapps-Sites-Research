// Paste-in UI for the "What Does This dApp See?" auditor (CLAUDE-AUDIT-2).
// Everything runs locally in the page: the analyser is the same
// src/auditor.mjs the node tests exercise, imported as an ES module.
// No fetch, no wallet, no network — pasted source never leaves the page.
// Report items are rendered with textContent only, so contract source
// can never inject markup into the report.

import { auditContract } from "./src/auditor.mjs";
import { CLEAN_SAMPLE, LEAKY_SAMPLE } from "./src/samples.mjs";

const form = document.querySelector("#auditor-form");
const nameInput = document.querySelector("#contract-name");
const sourceInput = document.querySelector("#contract-source");
const errorBox = document.querySelector("#form-error");
const resultsBox = document.querySelector("#results");
const resultsEmpty = document.querySelector("#results-empty");
const reportName = document.querySelector("#report-name");

function fillList(id, items, emptyText) {
  const list = document.querySelector(id);
  list.replaceChildren();
  const rows = items.length > 0 ? items : [emptyText];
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
  fillList("#share-list", [
    ...report.share.ledgerFields.map((f) => `Ledger field: ${f}`),
    ...report.share.disclosedExpressions.map((e) => `Disclosed value: ${e}`),
  ], "Nothing found: no ledger fields and no disclose() calls.");
  fillList("#prove-list",
    report.prove.map((p) => `Circuit ${p.circuit} proves using private input(s): ${p.privateInputs.join(", ")} — the verifier learns the outcome, not the inputs.`),
    "No circuit gates on a private witness with assert().");
  fillList("#private-list",
    report.keepPrivate.map((w) => `Witness: ${w}()`),
    "No witness stays fully private under this heuristic — see warnings.");
  fillList("#warning-list",
    report.warnings.map((w) => `[${w.kind}] ${w.detail}`),
    "None of the two checked leak shapes (a witness passed bare to disclose(); a raw witness written to a ledger field) was found. This is not a security proof.");

  resultsEmpty.hidden = true;
  resultsBox.hidden = false;
});
