// Moonshroud extension shell popup (CLAUDE-SHROUD-3).
// Renders the slice-1 review core over the fixed sample requests.
// Simulated only: no wallet, no network, no site access, no storage.
// All rendering is textContent-only so sample data can never inject markup.
import { reviewRequest } from "../src/review.mjs";
import { SAMPLE_REQUESTS } from "../src/samples.mjs";

const samplesEl = document.getElementById("samples");
const reviewEl = document.getElementById("review");
const decisionEl = document.getElementById("decision");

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
  for (const label of ["Approve (simulated)", "Reject (simulated)"]) {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = label;
    b.addEventListener("click", () => {
      const p = document.createElement("p");
      p.textContent = `Decision recorded on screen only: ${label} — nothing was signed, proved, submitted or sent.`;
      decisionEl.replaceChildren(p);
    });
    decisionEl.append(b);
  }
}

for (const sample of SAMPLE_REQUESTS) {
  const b = document.createElement("button");
  b.type = "button";
  b.textContent = sample.label;
  b.addEventListener("click", () => show(sample));
  samplesEl.append(b);
}
