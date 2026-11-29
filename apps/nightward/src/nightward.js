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

  function updateLedger() {
    const snap = simulator.snapshot();
    byId("granted").textContent = String(snap.granted);
    byId("presentations").textContent = String(snap.presentations);
    byId("audits").textContent = String(snap.audits);
    byId("licences").textContent = String(snap.licences);
    byId("epoch").textContent = String(snap.epoch);
    byId("alice-status").textContent = snap.alice;
    byId("bob-status").textContent = snap.bob;
    byId("challenge").textContent = snap.challenge;
  }

  function run(role, action, message) {
    return async () => {
      if (busy) return;
      busy = true;
      try {
        const result = await action();
        updateLedger();
        if (message) announce(role, typeof message === "function" ? message(result) : message);
      } catch (error) {
        announce(role, error.message, "error");
      } finally {
        busy = false;
      }
    };
  }

  byId("grant-alice").addEventListener("click", run("issuer", async () => {
    await simulator.grant("alice");
    byId("grant-alice").disabled = true;
  }, "Alice's consent granted in the simulated ledger. Only the commitment is public — her records and scope witnesses are not."));
  byId("grant-bob").addEventListener("click", run("issuer", async () => {
    await simulator.grant("bob");
    byId("grant-bob").disabled = true;
  }, "Bob's consent granted in the simulated ledger. Only the commitment is public — his records and scope witnesses are not."));
  byId("revoke-alice").addEventListener("click", run("issuer", () => simulator.revoke("alice"),
    "Alice's consent revoked in the simulated ledger. Her presentations and new licences will now fail."));
  byId("advance-epoch").addEventListener("click", run("issuer", () => simulator.advanceEpoch(),
    "Epoch advanced. Consent windows end at epoch " + simulator.windowEnd + "."));

  byId("present-alice").addEventListener("click", run("donor", () => simulator.presentCriteria("alice", 1, 1),
    "Consent proven for this challenge. The buyer learned only that Alice's consent covers purpose 1 / class 1 — not her records or identity."));
  byId("present-bob").addEventListener("click", run("donor", () => simulator.presentCriteria("bob", 2, 2),
    "Consent proven for this challenge. The buyer learned only that Bob's consent covers purpose 2 / class 2 — not his records or identity."));
  byId("present-alice-out").addEventListener("click", run("donor", () => simulator.presentCriteria("alice", 2, 1),
    "Consent proven for this challenge."));

  byId("new-challenge").addEventListener("click", run("buyer", async () => {
    simulator.newChallenge();
  }, "Fresh challenge issued. An accepted answer to it cannot be replayed — ask the donor to present."));
  byId("licence-alice").addEventListener("click", run("buyer", () => simulator.licence("alice", 1, 1),
    (licenceId) => "Licence recorded for Alice in the simulated ledger (licence " + licenceId + "). The recorded payment amount is a public simulator stand-in — no tokens moved and no data was delivered."));
  byId("audit-bob").addEventListener("click", run("buyer", () => simulator.presentAudit("bob", 2, 2),
    "Audit presentation proven for this challenge. The auditor learned only that Bob's consent covers purpose 2 / class 2."));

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
