// Moonshroud extension shell popup (CLAUDE-SHROUD-3), with the
// simulated mediation flow wired in (CLAUDE-SHROUD-5).
// Renders the slice-1 review core over the fixed sample requests and
// runs decisions through the slice-4 mediator (../src/mediate.mjs)
// over a simulated wallet stub: an approval forwards the sample
// request to the stub, a rejection forwards nothing, and a blocked
// review is never forwarded. The mediation log is the mediator's own
// log, rendered on screen only.
// Simulated only: no wallet, no network, no site access, no storage.
// All rendering is textContent-only so sample data can never inject markup.
import { reviewRequest } from "../src/review.mjs";
import { SAMPLE_REQUESTS } from "../src/samples.mjs";
import { createMediator, createSimulatedWallet } from "../src/mediate.mjs";

const samplesEl = document.getElementById("samples");
const reviewEl = document.getElementById("review");
const decisionEl = document.getElementById("decision");
const logEl = document.getElementById("log");

let pendingDecision = "reject";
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
        `${e.method} — risk ${e.risk}, decision ${e.decision}, ` +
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

function show(sample) {
  const r = reviewRequest(sample.request);
  reviewEl.replaceChildren();
  decisionEl.replaceChildren();
  const badge = document.createElement("p");
  badge.textContent = `Risk: ${r.risk} — default action: ${r.defaultAction}`;
  reviewEl.append(badge);
  section("Shares", r.shares);
  section("Proves", r.proves);
  section("Keeps private", r.keepsPrivate);
  section("Warnings", r.warnings);
  section("Invented surface", r.invented);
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

renderLog();

for (const sample of SAMPLE_REQUESTS) {
  const b = document.createElement("button");
  b.type = "button";
  b.textContent = sample.label;
  b.addEventListener("click", () => show(sample));
  samplesEl.append(b);
}
