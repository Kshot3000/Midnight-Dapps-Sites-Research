// The scene in the opening is an extra. The page works the same without it.
if (document.documentElement.classList.contains("has-3d")) {
  import("./circle.mjs").then(({ openScene }) => openScene(document.getElementById("hero"))).catch((error) => {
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
  const { openSimulator, LARGEST_NUMBER } = await import("./browser-simulator.js");
  const simulator = await openSimulator();
  let busy = false;

  function updateLedger() {
    const snap = simulator.snapshot();
    byId("joined").textContent = String(snap.joined);
    byId("round").textContent = snap.closedEarly ? snap.round + " (closed early)" : snap.completed ? "Complete" : String(snap.round);
    byId("contributions").textContent = String(snap.contributions);
    byId("receiver").textContent = snap.receiver;
    byId("payments-empty").hidden = snap.payments.length > 0;
    byId("payments").replaceChildren(...snap.payments.map(({ code, lateFor, wentTo }) => {
      const item = document.createElement("li");
      const payment = document.createElement("strong");
      payment.textContent = simulator.units + " units" + (lateFor === null ? "" : ", late for round " + lateFor + " (to " + wentTo + ")");
      const from = document.createElement("span");
      from.textContent = "from one of the " + snap.joined + " members · code " + code + "…";
      item.append(payment, from);
      return item;
    }));
    for (const [name, rounds] of Object.entries(snap.missed)) byId("late-" + name).disabled = rounds.length === 0;
    byId("late-hint").textContent = Object.values(snap.missed).some((rounds) => rounds.length > 0)
      ? "Someone still owes for an earlier round. Paying late sends the units to that round’s receiver and lets an unpaid member back into the draw."
      : "Nobody owes for an earlier round.";
    byId("paid").textContent = String(snap.paid);
    byId("total-paid").textContent = String(snap.totalPaidOut);
    byId("total-refunded").textContent = String(snap.totalRefunded);
    byId("set-aside-pots").textContent = snap.setAside.length === 0 ? "None"
      : snap.setAside.map((pot) => pot.name + ", " + pot.units + " units").join("; ");
    byId("set-aside").disabled = snap.claimSecondsLeft === null;
    byId("claim-hint").textContent = snap.claimSecondsLeft === null
      ? "A drawn receiver has one hour to claim. After that anyone can set the pot aside, so the next round can open. The pot stays theirs to collect at any time."
      : snap.claimSecondsLeft > 0
        ? snap.receiver + " has " + Math.ceil(snap.claimSecondsLeft / 60) + " minutes left to claim. After that anyone can set the pot aside for " + snap.receiver + "."
        : snap.receiver + "’s hour is over. They can still claim, or anyone can set the pot aside for them.";
    for (const name of ["ada", "bo", "cy"]) byId("collect-" + name).disabled = snap[name] !== "Pot set aside";
    const noticeOpen = snap.noticeSecondsLeft !== null && !snap.closedEarly;
    byId("notice").textContent = snap.closedEarly ? "Circle closed"
      : !noticeOpen ? "None"
      : snap.noticeSecondsLeft === 0 ? "Time is up" : Math.ceil(snap.noticeSecondsLeft / 60) + " minutes left";
    for (const [name, refundable] of Object.entries(snap.refundable)) {
      byId("notice-" + name).disabled = !snap.started || snap.completed || noticeOpen;
      byId("refund-" + name).disabled = !refundable;
    }
    byId("close-circle").disabled = !noticeOpen;
    byId("wait-notice").disabled = !noticeOpen;
    byId("ada-status").textContent = snap.ada;
    byId("bo-status").textContent = snap.bo;
    byId("cy-status").textContent = snap.cy;
  }

  // A member whose round has finished takes no part in later draws.
  function openNextDraw() {
    const snap = simulator.snapshot();
    for (const member of ["ada", "bo", "cy"]) {
      const finished = snap[member] !== "Joined";
      byId("commit-" + member).disabled = finished;
      byId("reveal-" + member).disabled = finished;
    }
  }

  // Tickets are 64-bit numbers. Show them on a 0 to 100 scale.
  const outOf100 = (ticket) => (Number(ticket / 2n ** 40n) / 2 ** 24 * 100).toFixed(2);

  function showDraw() {
    const lines = simulator.drawLines();
    byId("draw-result").hidden = lines.length === 0;
    byId("draw-lines").replaceChildren(...lines.map((line) => {
      const item = document.createElement("li");
      const name = document.createElement("strong");
      name.textContent = line.name + (line.won ? " — receives the pot" : "");
      const number = document.createElement("span");
      number.textContent = line.forfeited
        ? "Never revealed, so out of this round's draw"
        : "Number " + (line.number === LARGEST_NUMBER ? "(the largest possible) " : "") + line.number;
      item.append(name, number);
      if (!line.forfeited) {
        const meter = document.createElement("meter");
        meter.max = 100;
        meter.value = Number(outOf100(line.ticket));
        meter.textContent = outOf100(line.ticket);
        meter.setAttribute("aria-label", line.name + "'s ticket");
        const ticket = document.createElement("span");
        ticket.className = "ticket";
        ticket.textContent = "Ticket " + outOf100(line.ticket) + " of 100";
        item.append(meter, ticket);
      }
      item.classList.toggle("won", Boolean(line.won));
      return item;
    }));
  }

  function run(role, action, message) {
    return async () => {
      if (busy) return;
      busy = true;
      try {
        await action();
        updateLedger();
        showDraw();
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
      label + " contributed " + simulator.units + " units. The ledger shows that a member paid, but not that it was " + label + "."));
    let late = null;
    byId("late-" + name).addEventListener("click", run("members", async () => {
      late = await simulator.payMissedRound(name);
    }, () => label + " paid " + simulator.units + " units for round " + late.round + ". They " + (late.setAside
        ? "were added to the pot set aside for " + late.receiver
        : "went to " + late.receiver + ", who received that round") + ". " + (late.stillMissed > 0
        ? label + " still has " + late.stillMissed + " missed " + (late.stillMissed === 1 ? "round" : "rounds") + " to pay."
        : label + " has no earlier round left to pay.")));
    let collected = null;
    byId("collect-" + name).addEventListener("click", run("draw", async () => {
      collected = await simulator.claimSetAsidePot(name);
    }, () => label + " collected the " + collected.units + " units set aside from round " + collected.round + "."));
    byId("notice-" + name).addEventListener("click", run("close", () => simulator.giveCloseNotice(name),
      "Notice given. The ledger shows that a member gave it, but not that it was " + label + ". Members now have one hour to pay what they owe and enter the draw, which cancels the notice."));
    byId("refund-" + name).addEventListener("click", run("close", () => simulator.takeRefund(name),
      label + " took back " + simulator.units + " units. The ledger shows which payment was returned, but not that it was " + label + "’s."));
    byId("commit-" + name).addEventListener("click", run("draw", async () => {
      await (name === "cy" && byId("rig-cy").checked
        ? simulator.commitDraw(name, LARGEST_NUMBER)
        : simulator.commitDraw(name));
      byId("commit-" + name).disabled = true;
    }, label + " committed a secret number. Only the commitment is public until the reveal."));
    byId("reveal-" + name).addEventListener("click", run("draw", async () => {
      await simulator.revealDraw(name);
      byId("reveal-" + name).disabled = true;
    }, label + " revealed their number — a public act, so anyone can check the draw."));
  }

  byId("start-circle").addEventListener("click", run("organizer", () => simulator.start(),
    "Circle started. Round 1 is open for contributions."));
  byId("wait-window").addEventListener("click", run("draw", () => simulator.waitOneWindow(),
    "One simulated hour has passed. Members who have not acted no longer hold up the draw."));
  byId("wait-notice").addEventListener("click", run("close", () => simulator.waitOneWindow(),
    "One simulated hour has passed."));
  byId("close-circle").addEventListener("click", run("close", () => simulator.closeCircle(),
    "Circle closed. Everyone who paid this round can take that payment back. Pots from earlier rounds are final."));
  byId("run-draw").addEventListener("click", run("draw", () => simulator.draw(),
    () => "Draw complete. This round's receiver is " + simulator.snapshot().receiver + " — the highest ticket, worked out from every revealed number added together."));
  byId("claim-pot").addEventListener("click", run("draw", async () => {
    const receiver = simulator.snapshot().receiver;
    const name = { Ada: "ada", Bo: "bo", Cy: "cy" }[receiver];
    if (!name) throw new Error("This round has not been drawn yet.");
    await simulator.claim(name);
    openNextDraw();
  }, () => {
    const snap = simulator.snapshot();
    return snap.completed && snap.setAside.length > 0
      ? "Final pot claimed. The circle is complete, and a pot is still set aside for " + snap.setAside.map((pot) => pot.name).join(" and ") + " to collect."
      : snap.completed
      ? "Final pot claimed. The circle is complete — every member was paid exactly once, and the total paid out equals what members paid in."
      : "Pot claimed by this round's receiver. Round " + snap.round + " is now open.";
  }));

  byId("set-aside").addEventListener("click", run("draw", async () => {
    await simulator.setPotAside();
    openNextDraw();
  }, () => {
    const snap = simulator.snapshot();
    const pot = snap.setAside.at(-1);
    return pot.units + " units are set aside for " + pot.name + ", who can collect them at any time. "
      + (snap.completed ? "The circle is complete." : "Round " + snap.round + " is now open.");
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
