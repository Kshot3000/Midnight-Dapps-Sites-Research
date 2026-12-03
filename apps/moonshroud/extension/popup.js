// Moonshroud extension shell popup (CLAUDE-SHROUD-3), with the
// simulated mediation flow wired in (CLAUDE-SHROUD-5).
// Renders the slice-1 review core over the fixed sample requests and
// runs decisions through the slice-4 mediator (./src/mediate.mjs)
// over a simulated wallet stub: an approval forwards the sample
// request to the stub, a rejection forwards nothing, and a blocked
// review is never forwarded. The mediation log is the mediator's own
// log, rendered on screen only.
// Simulated only: no wallet, no network, no site access, no storage.
// All rendering is textContent-only so sample data can never inject markup.
//
// CLAUDE-SHROUD-41: the popup also reviews a request the user pastes
// themselves (JSON shaped like a connector call), the slice-39 panel
// brought to this surface. A pasted request is REVIEWED ONLY: it is
// parsed and run through the same reviewRequest core, and it is never
// handed to the mediator — showing a custom review clears the
// approve / reject buttons, so nothing about a pasted request can be
// forwarded, not even to the simulated wallet stub. Invalid JSON, or
// JSON that is not a reviewable request object, gets an error line
// and reviews nothing.
// CLAUDE-SHROUD-103: the popup review carries the same identifying
// header as the review page (method / origin / network), and its
// mediation log names origin and network too — before this slice the
// popup showed only the risk badge and a method-only log line, so a
// pasted request's review in the popup never said which request, from
// where, on which network it was judging. The network is named
// through the core's networkLabel, never raw coercion (the page's
// CLAUDE-SHROUD-102 rule, brought to this surface).
import { reviewRequest, networkLabel } from "./src/review.mjs?v=14";
import { SAMPLE_REQUESTS } from "./src/samples.mjs?v=2";
import { createMediator, createSimulatedWallet } from "./src/mediate.mjs?v=8";

const samplesEl = document.getElementById("samples");
const reviewEl = document.getElementById("review");
const decisionEl = document.getElementById("decision");
const logEl = document.getElementById("log");
const customText = document.getElementById("custom-request-text");
const customButton = document.getElementById("custom-review-button");
const customError = document.getElementById("custom-review-error");

let pendingDecision = "reject";
let reviewedOnlyNote = null;
const mediator = createMediator({
  wallet: createSimulatedWallet(),
  decide: () => pendingDecision,
});

function renderLog() {
  logEl.replaceChildren();
  const h = document.createElement("h2");
  h.textContent = "Mediation log (simulated)";
  logEl.append(h);
  const ul = document.createElement("ul");
  const entries = mediator.log.length
    ? mediator.log.map((e) =>
        `${e.method} from ${e.origin ?? "(no origin)"} on ${networkLabel(e.network, "(no network)")} — risk ${e.risk}, decision ${e.decision}, ` +
        (e.forwarded ? "forwarded to the simulated wallet stub" : "not forwarded"))
    : ["No mediated requests yet."];
  for (const text of entries) {
    const li = document.createElement("li");
    li.textContent = text;
    ul.append(li);
  }
  logEl.append(ul);
}

function section(title, items) {
  if (!items.length) return;
  const h = document.createElement("h2");
  h.textContent = title;
  reviewEl.append(h);
  const ul = document.createElement("ul");
  for (const item of items) {
    const li = document.createElement("li");
    li.textContent = item;
    ul.append(li);
  }
  reviewEl.append(ul);
}

function renderReview(r) {
  reviewEl.replaceChildren();
  const header = document.createElement("p");
  header.textContent = `${r.method} from ${r.origin ?? "(no origin)"} on ${networkLabel(r.network, "(no network)")}`;
  reviewEl.append(header);
  const badge = document.createElement("p");
  badge.textContent = `Risk: ${r.risk} — default action: ${r.defaultAction}`;
  reviewEl.append(badge);
  section("Shares", r.shares);
  section("Proves", r.proves);
  section("Keeps private", r.keepsPrivate);
  section("Warnings", r.warnings);
  section("Invented surface", r.invented);
}

function show(sample) {
  // CLAUDE-SHROUD-54 (GROK-79 F1): a sample review replaces whatever
  // the custom panel last did, so a stale custom-review error line
  // must not stay on screen above the sample's review.
  customError.hidden = true;
  reviewedOnlyNote = null;
  renderReview(reviewRequest(sample.request));
  decisionEl.replaceChildren();
  for (const verb of ["approve", "reject"]) {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = verb === "approve" ? "Approve (simulated)" : "Reject (simulated)";
    b.addEventListener("click", async () => {
      pendingDecision = verb;
      const out = await mediator.request(sample.request);
      const p = document.createElement("p");
      if (out.outcome === "blocked") {
        p.textContent = "Simulated mediation: blocked by the review — never forwarded, and the simulated wallet stub never saw it. Nothing was signed, proved, submitted or sent.";
      } else if (out.outcome === "forwarded") {
        p.textContent = `Simulated mediation: approved — forwarded to the simulated wallet stub, which answered: "${out.result.result}" Nothing was signed, proved, submitted or sent.`;
      } else {
        p.textContent = "Simulated mediation: rejected — not forwarded; the simulated wallet stub never saw it. Nothing was signed, proved, submitted or sent.";
      }
      decisionEl.replaceChildren(p);
      renderLog();
    });
    decisionEl.append(b);
  }
}

// CLAUDE-SHROUD-41: review a pasted request. Review only — the
// mediator is never touched here, and the decision area is cleared
// of its approve / reject buttons before the note is shown, so the
// buttons cannot act on the pasted request either.
function reviewCustom() {
  customError.hidden = true;
  let parsed;
  try {
    parsed = JSON.parse(customText.value);
  } catch {
    // CLAUDE-SHROUD-54 (GROK-79 F1): a refused paste clears the
    // earlier reviewed-only note, so it does not sit beside the error.
    reviewedOnlyNote?.remove();
    reviewedOnlyNote = null;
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
    reviewedOnlyNote?.remove();
    reviewedOnlyNote = null;
    customError.textContent =
      `That JSON is not a reviewable request: ${error.message}. Nothing was reviewed or sent anywhere.`;
    customError.hidden = false;
    return;
  }
  renderReview(review);
  decisionEl.replaceChildren();
  const note = document.createElement("p");
  note.textContent =
    "Your pasted request, reviewed only: the approve / reject mediation in this popup runs on the fixed samples only, " +
    "so a pasted request is never forwarded — not even to the simulated wallet stub. Nothing was signed, proved, submitted, or sent anywhere.";
  reviewedOnlyNote = note;
  decisionEl.append(note);
}

customButton.addEventListener("click", reviewCustom);

renderLog();

for (const sample of SAMPLE_REQUESTS) {
  const b = document.createElement("button");
  b.type = "button";
  b.textContent = sample.label;
  b.addEventListener("click", () => show(sample));
  samplesEl.append(b);
}
