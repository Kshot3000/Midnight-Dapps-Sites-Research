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
    byId("joined").textContent = String(snap.joined);
    byId("round").textContent = snap.completed ? "Complete" : String(snap.round);
    byId("contributions").textContent = String(snap.contributions);
    byId("receiver").textContent = snap.receiver;
    byId("paid").textContent = String(snap.paid);
    byId("total-paid").textContent = String(snap.totalPaidOut);
    byId("ada-status").textContent = snap.ada;
    byId("bo-status").textContent = snap.bo;
    byId("cy-status").textContent = snap.cy;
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

  for (const [name, label] of [["ada", "Ada"], ["bo", "Bo"], ["cy", "Cy"]]) {
    byId("join-" + name).addEventListener("click", run("members", async () => {
      await simulator.join(name);
      byId("join-" + name).disabled = true;
    }, label + " joined the circle in the simulated ledger. Only a commitment to the member secret is public — the secret itself is not."));
    byId("contribute-" + name).addEventListener("click", run("members", () => simulator.contribute(name),
      label + " contributed " + simulator.units + " units. The ledger records that a member contributed this round — never which member."));
    byId("commit-" + name).addEventListener("click", run("draw", async () => {
      await simulator.commitDraw(name);
      byId("commit-" + name).disabled = true;
    }, label + " committed a draw seed. Only the commitment is public until the reveal."));
    byId("reveal-" + name).addEventListener("click", run("draw", async () => {
      await simulator.revealDraw(name);
      byId("reveal-" + name).disabled = true;
      byId("commit-" + name).disabled = false;
    }, label + " revealed their draw seed — a public act, so the draw can scan only public state."));
  }

  byId("start-circle").addEventListener("click", run("organizer", () => simulator.start(),
    "Circle started. Round 1 is open for contributions."));
  byId("run-draw").addEventListener("click", run("draw", () => simulator.draw(),
    () => "Draw complete. This round's receiver is " + simulator.snapshot().receiver + " — already-paid members were skipped and unrevealed commitments forfeited."));
  byId("claim-pot").addEventListener("click", run("draw", async () => {
    const receiver = simulator.snapshot().receiver;
    const name = { Ada: "ada", Bo: "bo", Cy: "cy" }[receiver];
    if (!name) throw new Error("This round has not been drawn yet.");
    await simulator.claim(name);
    for (const member of ["ada", "bo", "cy"]) {
      byId("commit-" + member).disabled = false;
      byId("reveal-" + member).disabled = false;
    }
  }, () => {
    const snap = simulator.snapshot();
    return snap.completed
      ? "Final pot claimed. The circle is complete — every member was paid exactly once, and the total paid out equals what members paid in."
      : "Pot claimed by this round's receiver. Round " + snap.round + " is now open.";
  }));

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
