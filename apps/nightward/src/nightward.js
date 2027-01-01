// The scene in the opening is an extra. The page works the same without it.
if (document.documentElement.classList.contains("has-3d")) {
  import("./xray.mjs").then(({ openScene }) => openScene(document.getElementById("hero"))).catch((error) => {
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

const SCOPES = {
  1: "AI training with cohort A",
  2: "clinical research with cohort B",
};

function question({ kind, scope, payment }) {
  if (kind === "licence") return "a licence for " + SCOPES[scope] + ", payment " + payment;
  if (kind === "audit") return "an audit check that consent covers " + SCOPES[scope];
  return "a yes or no: does consent cover " + SCOPES[scope] + "?";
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
    byId("alice-key").textContent = snap.aliceKey;
    byId("bob-key").textContent = snap.bobKey;
    const { request } = snap;
    byId("request").textContent = request ? request.key : "None";
    byId("answer").textContent = !request ? "No request yet" : request.answered ? "Yes, consent covers it" : "Not answered";
    byId("asked").textContent = request
      ? simulator.asker + " asks for " + question(request)
      : "No request yet. Make one in the Buyer–Auditor panel.";
    return snap;
  }

  function run(role, action, message) {
    return async () => {
      if (busy) return;
      busy = true;
      try {
        const result = await action();
        const snap = updateLedger();
        announce(role, typeof message === "function" ? message(snap, result) : message);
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
  }, "Alice's consent granted in the simulated ledger. Her commitment, its last epoch and its status are public. What she agreed to is not."));
  byId("grant-bob").addEventListener("click", run("issuer", async () => {
    await simulator.grant("bob");
    byId("grant-bob").disabled = true;
  }, "Bob's consent granted in the simulated ledger. His commitment, its last epoch and its status are public. What he agreed to is not."));
  byId("revoke-alice").addEventListener("click", run("issuer", () => simulator.revoke("alice"),
    "Alice's consent revoked in the simulated ledger. Her presentations and new licences will now fail."));
  byId("impersonate-alice").addEventListener("click", run("issuer", () => simulator.answerAsAliceFromIssuer(),
    "Refused by the contract. The issuer used Alice's donor key, her scope and her place in the tree, but only the secret on her own device can answer for her."));
  byId("advance-epoch").addEventListener("click", run("issuer", () => simulator.advanceEpoch(),
    "Epoch advanced. Consent is valid through epoch " + simulator.windowEnd + "."));

  const answered = ({ request }) => request.kind === "licence"
    ? "Licence recorded in the simulated ledger under the buyer's request. Its purpose, class and payment are public. No tokens moved and no data was delivered."
    : "Accepted in the simulated ledger. The asker can see that a live consent covers its request, but not whose consent it is.";
  byId("present-alice").addEventListener("click", run("donor", () => simulator.present("alice"), answered));
  byId("present-bob").addEventListener("click", run("donor", () => simulator.present("bob"), answered));
  byId("cheat-scope").addEventListener("click", run("donor", () => simulator.presentOwnScope(),
    ({ request }, name) => (name === "alice" ? "Alice" : "Bob") + " answered about " + SCOPES[name === "alice" ? 1 : 2]
      + " instead, and the contract recorded that as a different request. The asker's own request for " + SCOPES[request.scope] + " is "
      + (request.answered ? "already answered by someone else." : "still not answered.")));

  for (const [name, donor] of [["alice", "Alice"], ["bob", "Bob"]]) {
    byId("withdraw-" + name).addEventListener("click", run("donor", () => simulator.withdraw(name),
      donor + " took back their consent without the issuer. New answers and licences under it will now fail. Licences already recorded stay, and data already delivered cannot be recalled."));
  }

  byId("new-request").addEventListener("click", run("buyer",
    () => simulator.newRequest(byId("kind").value, Number(byId("scope").value)),
    ({ request }) => "New request made for " + question(request) + (request.kind === "criteria" ? " " : ". ") + "Ask the donor to answer it."));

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
