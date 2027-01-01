// The scene in the opening is an extra. The page works the same without it.
if (document.documentElement.matches(".has-3d:not(.pictures)")) {
  import("./marbles.mjs").then(({ openScene }) => openScene(document.getElementById("hero"))).catch((error) => {
    console.warn("The 3D opening did not start.", error);
    dispatchEvent(new Event("no-3d"));
  });
}

const byId = (id) => document.getElementById(id);
const roles = Array.from(document.querySelectorAll("[data-role]"));

for (const button of roles) {
  button.addEventListener("click", () => {
    for (const role of roles) {
      const selected = role === button;
      role.setAttribute("aria-pressed", String(selected));
      byId(role.dataset.role).hidden = !selected;
    }
  });
}

function announce(role, message, tone = "success") {
  const status = byId(role + "-status");
  status.dataset.tone = tone;
  status.textContent = message;
}

function splitText(terms) {
  return terms.freelancer + " to the freelancer, " + terms.client + " back to the client";
}

function readShare(role) {
  const value = byId(role + "-share").value.trim();
  if (!/^\d{1,9}$/.test(value)) throw new Error("Enter the freelancer's share as a whole number.");
  return Number(value);
}

async function start() {
  const { openSimulator } = await import("./browser-simulator.js");
  const simulator = await openSimulator();
  let busy = false;
  let endedDispute = false;
  let overdue;

  function updateLedger() {
    const snap = simulator.snapshot();
    byId("phase").textContent = snap.phase;
    byId("time").textContent = String(snap.time);
    byId("delivery-deadline").textContent = String(snap.deliveryDeadline);
    byId("review-deadline").textContent = String(snap.reviewDeadline);
    byId("resolve-deadline").textContent = String(snap.resolveDeadline);
    byId("next-step").textContent = snap.next;

    const open = ["Funded", "Delivered", "Disputed"].includes(snap.phase);
    byId("split-offer").textContent = snap.phase === "Split" ? "Accepted"
      : open && snap.offerFrom ? "From the " + snap.offerFrom : "None";
    for (const role of ["client", "freelancer"]) {
      const mine = snap.offerFrom === role;
      const offer = byId(role + "-offer");
      offer.hidden = !open || !snap.offerFrom;
      byId(role + "-accept-split").hidden = offer.hidden || mine;
      byId(role + "-withdraw-split").hidden = offer.hidden || !mine;
      offer.textContent = offer.hidden ? "" : (mine ? "Your open offer: " : "The " + snap.offerFrom + " offers: ")
        + splitText(snap.terms) + ". Only the two of you see these numbers.";
    }
  }

  function run(role, action, message) {
    return async () => {
      if (busy) return;
      busy = true;
      try {
        await action();
        updateLedger();
        // The state moved on, so what the other panels last said may be out of date.
        for (const other of ["client", "freelancer", "arbiter"]) {
          if (other !== role) byId(other + "-status").textContent = "";
        }
        if (message) announce(role, typeof message === "function" ? message() : message);
      } catch (error) {
        announce(role, error.message, "error");
      } finally {
        busy = false;
      }
    };
  }

  byId("create-escrow").addEventListener("click", run("client", async () => {
    await simulator.createEscrow();
    for (const id of ["fund", "accept-release", "client-dispute", "settle-overdue", "advance-time"]) {
      byId(id).disabled = false;
    }
    byId("create-escrow").disabled = true;
  }, "Simulated escrow created. Fund it in Client to start the lifecycle."));

  byId("fund").addEventListener("click", run("client", () => simulator.fund(),
    "Escrow funded in the simulated ledger. The locked amount stays off-ledger — only its commitment is public."));
  byId("accept-release").addEventListener("click", run("client", async () => {
    endedDispute = simulator.snapshot().phase === "Disputed";
    await simulator.acceptRelease();
  }, () => (endedDispute ? "You gave in and ended the dispute." : "Delivery accepted.")
    + " Escrow released in the simulated ledger — it can no longer be refunded."));
  byId("client-dispute").addEventListener("click", run("client", () => simulator.clientDispute(),
    "Escrow disputed by the client. The arbiter has until the arbiter deadline to decide."));
  byId("settle-overdue").addEventListener("click", run("client", async () => {
    overdue = simulator.snapshot().phase;
    await simulator.settleOverdue();
  }, () => ({
    Funded: "Delivery deadline passed with no delivery claimed.",
    Delivered: "Review deadline passed with the delivery unchallenged.",
    Disputed: "The arbiter did not decide in time, so it ends as if nobody had disputed.",
  })[overdue] + " Escrow " + simulator.snapshot().phase.toLowerCase() + " in the simulated ledger."));
  byId("advance-time").addEventListener("click", run("client", () => simulator.advanceTime(),
    "Simulated time advanced."));

  byId("claim-delivery").addEventListener("click", run("freelancer", () => simulator.claimDelivery(),
    "Delivery claimed in the simulated ledger. Only the work commitment is public — the contract did not verify the work."));
  byId("freelancer-dispute").addEventListener("click", run("freelancer", () => simulator.freelancerDispute(),
    "Escrow disputed by the freelancer. The arbiter has until the arbiter deadline to decide."));

  byId("freelancer-refund").addEventListener("click", run("freelancer", async () => {
    endedDispute = simulator.snapshot().phase === "Disputed";
    await simulator.freelancerRefund();
  }, () => (endedDispute ? "You gave in and ended the dispute." : "You handed the job back.")
    + " Escrow refunded in the simulated ledger — it can no longer be released."));

  for (const role of ["client", "freelancer"]) {
    const other = role === "client" ? "freelancer" : "client";
    byId(role + "-offer-split").addEventListener("click", run(role, async () => simulator.offerSplit(role, readShare(role)),
      "Split offered. The ledger shows that you made an offer, not the numbers. The " + other + " can accept it."));
    byId(role + "-withdraw-split").addEventListener("click", run(role, () => simulator.withdrawSplit(role),
      "Offer withdrawn. The " + other + " can no longer accept it."));
    byId(role + "-accept-split").addEventListener("click", run(role, () => simulator.acceptSplit(role),
      () => "Split agreed: " + splitText(simulator.snapshot().terms) + ". The ledger shows a split, not the numbers. No tokens moved."));
  }

  byId("resolve-release").addEventListener("click", run("arbiter", () => simulator.resolveDispute(true),
    "Dispute resolved to release in the simulated ledger."));
  byId("resolve-refund").addEventListener("click", run("arbiter", () => simulator.resolveDispute(false),
    "Dispute resolved to refund in the simulated ledger."));

  updateLedger();
  for (const fieldset of document.querySelectorAll("fieldset")) {
    fieldset.disabled = false;
  }
}

start().catch((error) => {
  const status = byId("boot-status");
  status.textContent = "Could not start the contract simulator. " + error.message;
  status.hidden = false;
});

import("./live-job.mjs").then(({ start: open }) => open()).catch((error) => {
  console.warn(error);
  byId("job-status").textContent = "The part for real jobs could not start. Reload the page, or try another browser.";
});
