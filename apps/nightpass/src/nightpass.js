
// The white room in the opening is an extra. The page works the same without it.
if (document.documentElement.classList.contains("has-3d")) {
  import("./foil.mjs").then(({ openFoil }) => openFoil(document.getElementById("hero"))).catch((error) => {
    console.warn("The 3D opening did not start.", error);
    document.documentElement.classList.remove("has-3d");
  });
}
const verifierSite = "https://members.example";
const byId = (id) => document.getElementById(id);
const roles = Array.from(document.querySelectorAll("[data-role]"));
const issuerCommitment = byId("issuer-commitment");
const issuerExpiry = byId("issuer-expiry");
const holderCommitment = byId("holder-commitment");
const holderChallenge = byId("holder-challenge");
const holderSite = byId("holder-site");
const verifierChallenge = byId("verifier-challenge");
const loadCommitment = byId("load-commitment");
const loadChallenge = byId("load-challenge");
const checkChallenge = byId("check-challenge");
const advanceEpoch = byId("advance-epoch");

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
  const { openSimulator } = await import("./simulator.js");
  const simulator = await openSimulator();
  let busy = false;

  function updateLedger() {
    const { issued, active, accepted, epoch } = simulator.snapshot();
    byId("issued").textContent = issued;
    byId("active").textContent = active;
    byId("accepted").textContent = accepted;
    byId("epoch").textContent = epoch;
  }

  function run(role, action) {
    return async (event) => {
      event.preventDefault();
      if (busy) return;
      busy = true;
      try {
        await action(event);
        updateLedger();
      } catch (error) {
        announce(role, error.message, "error");
      } finally {
        busy = false;
      }
    };
  }

  byId("create-pass").addEventListener("click", run("holder", () => {
    holderCommitment.value = simulator.createPass();
    byId("holder-output").hidden = false;
    byId("create-pass").hidden = true;
    holderCommitment.focus();
    loadCommitment.disabled = false;
    announce("holder", "Simulated passport created. Register this commitment in Issuer.");
  }));

  loadCommitment.addEventListener("click", () => {
    issuerCommitment.value = holderCommitment.value;
    issuerCommitment.focus();
  });

  byId("issuer-form").addEventListener("submit", run("issuer", async (event) => {
    const commitment = issuerCommitment.value;
    if (event.submitter?.value === "revoke") {
      await simulator.revoke(commitment);
      announce("issuer", "Commitment revoked in the simulated ledger.");
    } else {
      await simulator.register(commitment, issuerExpiry.value);
      announce("issuer", "Commitment registered in the simulated ledger.");
    }
  }));

  advanceEpoch.addEventListener("click", run("issuer", async () => {
    await simulator.advanceEpoch();
    announce("issuer", "Epoch advanced in the simulated ledger.", "neutral");
  }));

  byId("issue-challenge").addEventListener("click", run("verifier", async () => {
    verifierChallenge.value = await simulator.issueChallenge(verifierSite);
    byId("verifier-output").hidden = false;
    holderChallenge.value = "";
    byId("holder-status").textContent = "";
    loadChallenge.disabled = false;
    checkChallenge.disabled = false;
    announce("verifier", "Fresh simulated challenge issued. Load it in Holder to present.", "neutral");
  }));

  loadChallenge.addEventListener("click", () => {
    holderChallenge.value = verifierChallenge.value;
    holderChallenge.focus();
  });

  byId("holder-form").addEventListener("submit", run("holder", async () => {
    const site = holderSite.value;
    await simulator.present(holderChallenge.value, site);
    if (site === verifierSite) {
      announce("holder", "Simulated presentation accepted. Check the result in Verifier.");
    } else {
      announce("holder", `Answered for ${new URL(site).host} only. The copycat can’t use it at members.example, which still sees no answer. Check in Verifier.`, "neutral");
    }
  }));

  checkChallenge.addEventListener("click", run("verifier", () => {
    if (simulator.checkChallenge()) {
      announce("verifier", "Accepted in simulation. An active, unexpired credential answered members.example.");
    } else {
      announce("verifier", "Pending in simulation. members.example has no answer to this challenge.", "neutral");
    }
  }));

  updateLedger();
  for (const fieldset of document.querySelectorAll("fieldset")) {
    fieldset.disabled = false;
  }
  advanceEpoch.disabled = false;
}

start().catch((error) => {
  const status = byId("boot-status");
  status.textContent = "Could not start the contract simulator. " + error.message;
  status.hidden = false;
});
