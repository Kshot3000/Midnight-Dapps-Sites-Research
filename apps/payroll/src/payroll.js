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
    byId("issued").textContent = String(snap.issued);
    byId("accepted").textContent = String(snap.accepted);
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
        await action();
        updateLedger();
        if (message) announce(role, message);
      } catch (error) {
        announce(role, error.message, "error");
      } finally {
        busy = false;
      }
    };
  }

  byId("issue-alice").addEventListener("click", run("issuer", async () => {
    await simulator.issue("alice");
    byId("issue-alice").disabled = true;
  }, "Alice's credential issued in the simulated ledger. Only the commitment is public — her salary, tenure and employer are not."));
  byId("issue-bob").addEventListener("click", run("issuer", async () => {
    await simulator.issue("bob");
    byId("issue-bob").disabled = true;
  }, "Bob's credential issued in the simulated ledger. Only the commitment is public — his salary, tenure and employer are not."));
  byId("revoke-alice").addEventListener("click", run("issuer", () => simulator.revoke("alice"),
    "Alice's credential revoked in the simulated ledger. Her presentations will now fail."));
  byId("advance-epoch").addEventListener("click", run("issuer", () => simulator.advanceEpoch(),
    "Epoch advanced. Credentials expire at epoch " + simulator.expiresAtEpoch + "."));

  byId("present-comp-alice").addEventListener("click", run("holder", () => simulator.presentCompensation("alice"),
    "Salary threshold proven for this challenge. The verifier learned only that the threshold was met — not Alice's salary, tenure or employer."));
  byId("present-comp-bob").addEventListener("click", run("holder", () => simulator.presentCompensation("bob"),
    "Salary threshold proven for this challenge. The verifier learned only that the threshold was met."));
  byId("present-tenure-alice").addEventListener("click", run("holder", () => simulator.presentTenure("alice"),
    "Tenure threshold proven for this challenge. The verifier learned only that the threshold was met — not Alice's tenure, salary or employer."));
  byId("present-tenure-bob").addEventListener("click", run("holder", () => simulator.presentTenure("bob"),
    "Tenure threshold proven for this challenge. The verifier learned only that the threshold was met."));

  byId("new-challenge").addEventListener("click", run("verifier", async () => {
    simulator.newChallenge();
  }, "Fresh challenge issued. An accepted answer to it cannot be replayed — ask the holder to present."));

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
