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

async function start() {
  const { openSimulator } = await import("./browser-simulator.js");
  const simulator = await openSimulator();
  let busy = false;
  let endedDispute = false;

  function updateLedger() {
    const snap = simulator.snapshot();
    byId("phase").textContent = snap.phase;
    byId("time").textContent = String(snap.time);
    byId("delivery-deadline").textContent = String(snap.deliveryDeadline);
    byId("review-deadline").textContent = String(snap.reviewDeadline);
    byId("resolve-deadline").textContent = String(snap.resolveDeadline);
    byId("next-step").textContent = snap.next;
  }

  function run(role, action, message) {
    return async () => {
      if (busy) return;
      busy = true;
      try {
        await action();
        updateLedger();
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
    for (const id of ["fund", "accept-release", "client-dispute", "refund-expired", "release-review", "settle-undecided", "advance-time"]) {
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
  byId("refund-expired").addEventListener("click", run("client", () => simulator.refundIfExpired(),
    "Delivery deadline passed with no delivery claimed. Escrow refunded in the simulated ledger."));
  byId("release-review").addEventListener("click", run("client", () => simulator.releaseAfterReview(),
    "Review deadline passed with the delivery unchallenged. Escrow released in the simulated ledger."));
  byId("settle-undecided").addEventListener("click", run("client", () => simulator.settleUndecidedDispute(),
    () => "The arbiter did not decide in time. Escrow " + simulator.snapshot().phase.toLowerCase()
    + " in the simulated ledger, as if nobody had disputed."));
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
