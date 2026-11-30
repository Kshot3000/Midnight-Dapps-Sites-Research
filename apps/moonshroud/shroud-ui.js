// Review-screen simulator UI for Moonshroud (CLAUDE-SHROUD-2).
// Everything runs locally in the page: the reviewer is the same
// src/review.mjs the node tests exercise, imported as an ES module,
// and the requests are the fixed simulated samples from
// src/samples.mjs. No fetch, no wallet, no network — and the
// approve/reject buttons are part of the simulation: they record the
// decision on screen only. Review items are rendered with
// textContent only, so sample data can never inject markup.

import { reviewRequest } from "./src/review.mjs";
import { SAMPLE_REQUESTS } from "./src/samples.mjs";

const sampleList = document.querySelector("#sample-list");
const resultsBox = document.querySelector("#results");
const resultsEmpty = document.querySelector("#results-empty");
const reviewRequestLine = document.querySelector("#review-request");
const reviewRisk = document.querySelector("#review-risk");
const reviewDefault = document.querySelector("#review-default");
const inventedBlock = document.querySelector("#invented-block");
const decisionNote = document.querySelector("#decision-note");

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

function showReview(sample) {
  const review = reviewRequest(sample.request);
  reviewRequestLine.textContent =
    `${review.method} from ${review.origin ?? "(no origin)"} on ${review.network ?? "(no network)"}`;
  reviewRisk.textContent = review.risk;
  reviewRisk.dataset.risk = review.risk;
  reviewDefault.textContent = `— default action: ${review.defaultAction} (approval is yours alone)`;
  fillList("#share-list", review.shares, "Nothing: this request shares nothing with the site.");
  fillList("#prove-list", review.proves, "Nothing is proven by this request.");
  fillList("#private-list", review.keepsPrivate, "Nothing is listed as kept private for this request.");
  fillList("#warning-list", review.warnings, "No warnings for this request.");
  fillList("#invented-list", review.invented, "");
  inventedBlock.hidden = review.invented.length === 0;
  decisionNote.hidden = true;
  resultsEmpty.hidden = true;
  resultsBox.hidden = false;
}

for (const sample of SAMPLE_REQUESTS) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "button sample-button";
  button.textContent = sample.label;
  button.addEventListener("click", () => showReview(sample));
  sampleList.append(button);
}

function decide(verb, consequence) {
  decisionNote.textContent =
    `Simulated decision recorded: ${verb}. ${consequence} Nothing was signed, proved, submitted, or sent anywhere.`;
  decisionNote.hidden = false;
}

document.querySelector("#decide-approve").addEventListener("click", () =>
  decide("approved", "In the real browser, the request would now proceed with exactly the shares listed above."));
document.querySelector("#decide-reject").addEventListener("click", () =>
  decide("rejected", "In the real browser, the site would learn nothing beyond the fact that the request was refused."));
