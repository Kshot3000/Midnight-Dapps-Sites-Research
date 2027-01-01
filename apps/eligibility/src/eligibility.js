// The scene in the opening is an extra. The page works the same without it.
if (document.documentElement.classList.contains("has-3d")) {
  import("./fair.mjs").then(({ openScene }) => openScene(document.getElementById("hero"))).catch((error) => {
    console.warn("The 3D opening did not start.", error);
    document.documentElement.classList.remove("has-3d");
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
    byId("alice-key").textContent = snap.aliceKey;
    byId("bob-key").textContent = snap.bobKey;
    const { request } = snap;
    byId("request").textContent = request ? request.key : "None";
    byId("answer").textContent = !request ? "No request yet" : request.answered ? "Yes, minimum met" : "Not answered";
    byId("asked").textContent = request
      ? simulator.site + " asks for " + request.minimum + " or higher"
      : "No request yet. Make one in the Relying site panel.";
    return snap;
  }

  function run(role, action, message) {
    return async () => {
      if (busy) return;
      busy = true;
      try {
        await action();
        const snap = updateLedger();
        announce(role, typeof message === "function" ? message(snap) : message);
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
  }, "Alice's credential issued in the simulated ledger. Only the commitment is public — her attested attribute is not."));
  byId("issue-bob").addEventListener("click", run("issuer", async () => {
    await simulator.issue("bob");
    byId("issue-bob").disabled = true;
  }, "Bob's credential issued in the simulated ledger. Only the commitment is public — his attested attribute is not."));
  byId("revoke-alice").addEventListener("click", run("issuer", () => simulator.revoke("alice"),
    "Alice's credential revoked in the simulated ledger. Her presentations will now fail."));
  byId("impersonate-alice").addEventListener("click", run("issuer", () => simulator.answerAsAliceFromIssuer(),
    "Refused by the contract. The issuer used Alice's holder key, her attribute and her place in the tree, but only the secret on her own device can answer for her."));
  byId("advance-epoch").addEventListener("click", run("issuer", () => simulator.advanceEpoch(),
    "Epoch advanced. Credentials are valid through epoch " + simulator.expiresAtEpoch + "."));

  const answered = "Accepted in the simulated ledger. The site can see that its minimum was met, but not the attribute or who answered.";
  byId("present-alice").addEventListener("click", run("holder", () => simulator.present("alice"), answered));
  byId("present-bob").addEventListener("click", run("holder", () => simulator.present("bob"), answered));
  byId("cheat-bob").addEventListener("click", run("holder", () => simulator.present("bob", 10), (snap) =>
    "Bob showed 10 or higher, and the contract recorded that as a different request. The site's own request for "
    + snap.request.minimum + " or higher is " + (snap.request.answered ? "already answered by someone else." : "still not answered.")));

  byId("new-request").addEventListener("click", run("site",
    () => simulator.newRequest(byId("minimum").value),
    (snap) => "New request made for " + snap.request.minimum + " or higher. Ask the holder to answer it."));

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

import("./open-booth.mjs").then(({ start: openBooth }) => openBooth()).catch((error) => {
  console.warn(error);
  byId("real-status").textContent = "This part could not start. Reload the page to try again.";
});
