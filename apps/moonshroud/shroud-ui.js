// Review-screen simulator UI for Moonshroud (CLAUDE-SHROUD-2), with the
// simulated mediation flow wired in (CLAUDE-SHROUD-5).
// Everything runs locally in the page: the reviewer is the same
// src/review.mjs the node tests exercise, imported as an ES module,
// and the requests are the fixed simulated samples from
// src/samples.mjs. Decisions now run through the slice-4 mediator
// (src/mediate.mjs) over a simulated wallet stub: an approval forwards
// the sample request to the stub and shows its canned simulated
// answer; a rejection — and every blocked review — never reaches the
// stub. The mediation log below the review is the mediator's own log,
// rendered on screen only. No fetch, no real wallet, no network.
// Review items are rendered with textContent only, so sample data can
// never inject markup.
//
// CLAUDE-SHROUD-39: the review page also reviews a request the user
// pastes themselves (JSON shaped like a connector call). A pasted
// request is REVIEWED ONLY: it is parsed and run through the same
// reviewRequest core on this page, and it is never handed to the
// mediator — the approve / reject mediation below runs on the fixed
// samples only, so nothing about a pasted request is forwarded, not
// even to the simulated wallet stub. Invalid JSON, or JSON that is
// not a reviewable request object, gets an error line and reviews
// nothing.
//
// CLAUDE-SHROUD-102: the header above the review and the mediation
// log name the network through the core's networkLabel — the raw
// network was interpolated before, so a pasted request whose
// network was ["preview"] (blocked by the core) still displayed
// "on preview" here, the slice-96 defect surviving in this UI.

import { reviewRequest, networkLabel } from "./src/review.mjs?v=14";
import { SAMPLE_REQUESTS } from "./src/samples.mjs?v=2";
import { createMediator, createSimulatedWallet } from "./src/mediate.mjs?v=4";

const sampleList = document.querySelector("#sample-list");
const resultsBox = document.querySelector("#results");
const resultsEmpty = document.querySelector("#results-empty");
const reviewRequestLine = document.querySelector("#review-request");
const reviewRisk = document.querySelector("#review-risk");
const reviewDefault = document.querySelector("#review-default");
const inventedBlock = document.querySelector("#invented-block");
const decisionNote = document.querySelector("#decision-note");
const mediationLogList = document.querySelector("#mediation-log");
const customText = document.querySelector("#custom-request-text");
const customButton = document.querySelector("#custom-review-button");
const customError = document.querySelector("#custom-review-error");

let currentSample = null;
let pendingDecision = "reject";
const mediator = createMediator({
  wallet: createSimulatedWallet(),
  decide: () => pendingDecision,
});

function renderLog() {
  mediationLogList.replaceChildren();
  if (mediator.log.length === 0) {
    const li = document.createElement("li");
    li.textContent = "No mediated requests yet this session.";
    mediationLogList.append(li);
    return;
  }
  for (const entry of mediator.log) {
    const li = document.createElement("li");
    li.textContent =
      `${entry.method} from ${entry.origin ?? "(no origin)"} on ${networkLabel(entry.network, "(no network)")}` +
      ` — risk ${entry.risk}, decision ${entry.decision}, ` +
      (entry.forwarded ? "forwarded to the simulated wallet stub" : "not forwarded");
    mediationLogList.append(li);
  }
}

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

function renderReview(review) {
  reviewRequestLine.textContent =
    `${review.method} from ${review.origin ?? "(no origin)"} on ${networkLabel(review.network, "(no network)")}`;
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

function showReview(sample) {
  currentSample = sample;
  // CLAUDE-SHROUD-51 (GROK-78 F1): a sample review replaces whatever
  // the custom panel last did, so a stale custom-review error line
  // must not stay on screen above the sample's review.
  customError.hidden = true;
  renderReview(reviewRequest(sample.request));
}

for (const sample of SAMPLE_REQUESTS) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "button sample-button";
  button.textContent = sample.label;
  button.addEventListener("click", () => showReview(sample));
  sampleList.append(button);
}

// CLAUDE-SHROUD-39: review a pasted request. Review only — the
// mediator is never touched here, and currentSample is cleared so
// the approve / reject buttons cannot act on the pasted request
// either (decide() below returns at once with no current sample).
function reviewCustom() {
  customError.hidden = true;
  let parsed;
  try {
    parsed = JSON.parse(customText.value);
  } catch {
    // CLAUDE-SHROUD-57 (GROK-81 F1, the D7 half of GROK-78 F1): a
    // refused paste hides the earlier reviewed-only note, so it
    // does not sit beside the error — the popup did this in
    // slice 54; the page now matches.
    decisionNote.hidden = true;
    customError.textContent =
      "That is not valid JSON, so nothing was reviewed. A request looks like " +
      "{\"method\": \"connect\", \"origin\": \"https://example.com\", \"network\": \"preview\"}.";
    customError.hidden = false;
    return;
  }
  let review;
  try {
    review = reviewRequest(parsed);
  } catch (error) {
    // CLAUDE-SHROUD-57 (GROK-81 F1): same D7 rule as the bad-JSON
    // branch above — no reviewed-only note beside a refusal.
    decisionNote.hidden = true;
    customError.textContent =
      `That JSON is not a reviewable request: ${error.message}. Nothing was reviewed or sent anywhere.`;
    customError.hidden = false;
    return;
  }
  currentSample = null;
  renderReview(review);
  decisionNote.textContent =
    "Your pasted request, reviewed only: the approve / reject mediation on this page runs on the fixed samples only, " +
    "so a pasted request is never forwarded — not even to the simulated wallet stub. Nothing was signed, proved, submitted, or sent anywhere.";
  decisionNote.hidden = false;
}

customButton.addEventListener("click", reviewCustom);

async function decide(verb) {
  if (!currentSample) return;
  pendingDecision = verb;
  const out = await mediator.request(currentSample.request);
  if (out.outcome === "blocked") {
    decisionNote.textContent =
      "Simulated mediation: this request is blocked by the review, so it is never forwarded — " +
      "the simulated wallet stub never saw it, and no decision of yours can change that. Nothing was signed, proved, submitted, or sent anywhere.";
  } else if (out.outcome === "forwarded") {
    decisionNote.textContent =
      `Simulated mediation: you approved, so the request was forwarded to the simulated wallet stub, which answered: "${out.result.result}" ` +
      "That stub is part of the simulation — nothing was signed, proved, submitted, or sent anywhere.";
  } else {
    decisionNote.textContent =
      "Simulated mediation: rejected — the request was not forwarded, and the simulated wallet stub never saw it. " +
      "Nothing was signed, proved, submitted, or sent anywhere.";
  }
  decisionNote.hidden = false;
  renderLog();
}

document.querySelector("#decide-approve").addEventListener("click", () => decide("approve"));
document.querySelector("#decide-reject").addEventListener("click", () => decide("reject"));

renderLog();
