import { BID_CAPACITY, handoffKey, openSimulator, randomScalar, readOpenings, reserveCommitment } from "./simulator.mjs";
import lotImage from "../../../sites/hub/ideas/assets/obsidian-study.webp?url";

// The auction room in the opening is an extra. The page works the same without it.
if (document.documentElement.classList.contains("has-3d")) {
  import("./stage.mjs").then(({ openStage }) => openStage(document.getElementById("hero"))).catch((error) => {
    console.warn("The 3D opening did not start.", error);
    document.documentElement.classList.remove("has-3d");
  });
}

const deposit = 100n;
const commitDeadline = 60;
const revealDeadline = 120;
const finalizeDeadline = 180;
const phaseLabels = {
  setup: "Setup",
  commit: "Bidding open",
  reveal: "Opening window",
  close: "Ready to finalize",
  late: "Finalize deadline missed",
  done: "Finalized",
  cancelled: "Cancelled",
};

const get = (id) => document.getElementById(id);
const roleButtons = [...document.querySelectorAll("[data-role]")];
const receiptSelect = get("receipt-select");
const feedback = get("feedback");
let auction = null;
let role = "auctioneer";
let selectedSlot = 0;
let busy = false;

const hex = (bytes) => Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");

function randomBytes() {
  let bytes;
  do {
    bytes = crypto.getRandomValues(new Uint8Array(32));
  } while (bytes.every((byte) => byte === 0));
  return bytes;
}

function phaseOf(state) {
  if (!state) return "setup";
  if (state.finalized) return "done";
  if (state.cancelled) return "cancelled";
  if (auction.time < commitDeadline) return "commit";
  if (auction.time < revealDeadline) return "reveal";
  return auction.time < finalizeDeadline ? "close" : "late";
}

function slotLabel(slot) {
  return "Bid " + (Number(slot) + 1);
}

function slotStatus(state, slot, digest) {
  if (state.hasWinner && hex(state.winningCommitment) === hex(digest)) return "Winning bid";
  if (state.forfeited.member(slot)) return "Forfeited";
  if (state.opened.member(slot)) return "Opened";
  return "Committed";
}

function renderLedger(state) {
  get("ledger-empty").hidden = Boolean(state);
  get("ledger-view").hidden = !state;
  const list = get("ledger-bids");
  const result = get("result");
  list.replaceChildren();
  result.textContent = "";
  get("reserve-digest").textContent = "";
  if (!state) return;
  get("reserve-digest").textContent = hex(state.reserveDigest);
  const rows = [...state.bids].sort(([a], [b]) => Number(a - b));
  for (const [slot, digest] of rows) {
    const row = document.createElement("li");
    const title = document.createElement("strong");
    const badge = document.createElement("span");
    const code = document.createElement("code");
    title.textContent = slotLabel(slot);
    badge.textContent = slotStatus(state, slot, digest);
    code.textContent = hex(digest);
    row.append(title, badge, code);
    list.append(row);
  }
  get("bids-empty").hidden = rows.length > 0;
  result.hidden = !state.finalized && !state.cancelled;
  if (state.cancelled) {
    result.textContent = "Cancelled with no winner. The auctioneer missed the finalize deadline, so nobody forfeits.";
  }
  if (state.finalized) {
    const winner = rows.find(([, digest]) => hex(digest) === hex(state.winningCommitment));
    result.textContent = winner
      ? slotLabel(winner[0]) + " won at " + state.clearingPrice + " demo credits."
      : "No winner. No opened bid met the reserve.";
  }
}

function renderBidder(state, phase) {
  const count = Number(state?.bidCount ?? 0n);
  get("bidder-intro").textContent = {
    setup: "The auctioneer has to create an auction first.",
    commit: count === BID_CAPACITY
      ? "All eight bid slots are filled."
      : "Each new commitment adds another simulated bidder in this tab.",
    reveal: "Select a local receipt to open that bid before the reveal deadline.",
    close: "The opening window is closed. The auctioneer can finalize now.",
    late: "The auctioneer did not finalize in time. Anyone, bidders included, can now end the auction.",
    done: "Bidding has ended. View the public result in Observer.",
    cancelled: "The auction was cancelled with no winner. No bid amount was published.",
  }[phase];
  get("commit-form").hidden = phase !== "commit" || count === BID_CAPACITY;
  get("cancel-panel").hidden = phase !== "late";
  const localBids = auction?.bids ?? [];
  get("receipt-panel").hidden = localBids.length === 0;
  receiptSelect.replaceChildren(...localBids.map((_, i) => new Option(slotLabel(i), i)));
  get("receipt-amount").textContent = "";
  get("receipt-commitment").textContent = "";
  get("receipt-status").textContent = "";
  if (!localBids.length) return;
  receiptSelect.value = String(selectedSlot);
  const slot = BigInt(selectedSlot);
  const digest = state.bids.lookup(slot);
  const canOpen = phase === "reveal" && !state.opened.member(slot);
  get("receipt-amount").textContent = localBids[selectedSlot].amount + " demo credits";
  get("receipt-commitment").textContent = hex(digest);
  get("receipt-status").textContent = slotStatus(state, slot, digest);
  get("open-disclosure").hidden = !canOpen;
  get("open-bid").hidden = !canOpen;
}

function renderInbox(state, phase) {
  const show = phase === "reveal" || phase === "close";
  get("inbox").hidden = !show;
  if (!show) return;
  const openings = readOpenings(state, auction.secret);
  get("inbox-list").replaceChildren(...openings.flatMap((opening, slot) => {
    const row = document.createElement("li");
    const title = document.createElement("strong");
    const amount = document.createElement("span");
    title.textContent = slotLabel(slot);
    amount.textContent = opening.amount + " demo credits";
    row.append(title, amount);
    return [row];
  }));
  get("inbox-empty").hidden = openings.length > 0;
}

function renderAuctioneer(state, phase) {
  get("setup-form").hidden = phase !== "setup";
  get("manage-auction").hidden = phase === "setup";
  get("advance").hidden = !nextTime[phase];
  get("advance").textContent = {
    commit: "Advance to opening", reveal: "Advance to close", close: "Miss the finalize deadline",
  }[phase] ?? "";
  get("advance").classList.toggle("quiet", phase === "close");
  get("finalize").hidden = phase !== "close";
  get("reset").hidden = phase !== "done" && phase !== "cancelled";
  renderInbox(state, phase);
  get("manage-intro").textContent = {
    commit: "Bidders can add up to eight commitments. Advance the simulated clock to freeze the bid set.",
    reveal: "Bidders can open their commitments. Advance the clock again to close the opening window.",
    close: "Finalize against every slot marked opened. Tied bids use commitment order.",
    late: "The finalize deadline has passed, so you can no longer pick a winner. Anyone can end the auction from the Bidder view.",
    done: "The compiled simulator recorded a final result. Open Observer to review it.",
    cancelled: "The auction ended with no winner because it was not finalized in time.",
  }[phase] ?? "";
  get("manage-disclosure").textContent = {
    commit: "Advancing changes the simulated clock. The bid amounts stay off-ledger.",
    reveal: "Any slot still unopened when finalizing will be marked forfeited in the simulated ledger.",
    close: "Your key reads the opened amounts from the simulated ledger. They and the reserve stay in this tab. The ledger receives the winning commitment, clearing price and forfeiture flags.",
    late: "A cancelled auction has no winner and marks nobody forfeited.",
    done: "Reset clears this tab’s simulated ledger and all local receipts.",
    cancelled: "Reset clears this tab’s simulated ledger and all local receipts.",
  }[phase] ?? "";
}

const nextTime = { commit: commitDeadline, reveal: revealDeadline, close: finalizeDeadline };

function render() {
  const focused = document.activeElement;
  const state = auction?.sim.ledger();
  const phase = phaseOf(state);
  get("phase").textContent = phaseLabels[phase];
  get("time").textContent = auction ? auction.time + " s" : "—";
  get("count").textContent = (state?.bidCount ?? 0n) + " / " + BID_CAPACITY;
  get("opened-count").textContent = state?.opened.size() ?? 0n;
  get("forfeited-count").textContent = state?.forfeited.size() ?? 0n;
  for (const step of document.querySelectorAll("[data-phase]")) {
    if (step.dataset.phase === (["late", "done", "cancelled"].includes(phase) ? "close" : phase)) {
      step.setAttribute("aria-current", "step");
    } else {
      step.removeAttribute("aria-current");
    }
  }
  renderAuctioneer(state, phase);
  renderBidder(state, phase);
  renderLedger(state);
  if (focused?.closest("[hidden]")) get(role + "-title").focus();
}

async function run(action, message) {
  if (busy) return;
  busy = true;
  get("workspace").setAttribute("aria-busy", "true");
  feedback.textContent = "";
  delete feedback.dataset.error;
  try {
    await action();
    feedback.textContent = message;
  } catch (error) {
    feedback.dataset.error = "";
    feedback.textContent = error.message;
  } finally {
    busy = false;
    get("workspace").removeAttribute("aria-busy");
    render();
  }
}

for (const button of roleButtons) {
  button.addEventListener("click", () => {
    if (busy) return;
    role = button.dataset.role;
    for (const control of roleButtons) {
      const active = control.dataset.role === role;
      control.setAttribute("aria-pressed", String(active));
      get(control.dataset.role).hidden = !active;
    }
    feedback.textContent = "";
    get(role + "-title").focus();
  });
}

get("setup-form").addEventListener("submit", (event) => {
  event.preventDefault();
  if (auction) return;
  run(async () => {
    const auctionId = randomBytes();
    const reserve = { amount: BigInt(get("reserve").valueAsNumber), nonce: randomBytes() };
    const secret = randomScalar();
    const sim = await openSimulator({
      auctionId,
      commitDeadline: BigInt(commitDeadline),
      revealDeadline: BigInt(revealDeadline),
      finalizeDeadline: BigInt(finalizeDeadline),
      auctioneerKey: handoffKey(secret),
      depositUnits: deposit,
      reserveDigest: reserveCommitment(auctionId, reserve.amount, reserve.nonce),
    });
    auction = { sim, time: 0, bids: [], reserve, secret };
    selectedSlot = 0;
    event.target.reset();
  }, "Auction created. Switch to Bidder to commit a demo bid.");
});

get("advance").addEventListener("click", () => {
  const phase = phaseOf(auction?.sim.ledger());
  const time = nextTime[phase];
  if (!time) return;
  run(() => {
    auction.sim.advanceTo(time);
    auction.time = time;
  }, {
    commit: "The opening window is active.",
    reveal: "The opening window is closed.",
    close: "The finalize deadline has passed.",
  }[phase]);
});

get("commit-form").addEventListener("submit", (event) => {
  event.preventDefault();
  if (phaseOf(auction?.sim.ledger()) !== "commit") return;
  run(async () => {
    const bid = { amount: BigInt(get("amount").valueAsNumber), nonce: randomBytes() };
    await auction.sim.commit(bid);
    selectedSlot = auction.bids.push(bid) - 1;
    event.target.reset();
  }, "Bid commitment recorded. Your local receipt is below.");
});

receiptSelect.addEventListener("change", () => {
  if (!auction) return;
  selectedSlot = Number(receiptSelect.value);
  const state = auction.sim.ledger();
  renderBidder(state, phaseOf(state));
});

get("open-bid").addEventListener("click", () => {
  if (phaseOf(auction?.sim.ledger()) !== "reveal") return;
  const slot = selectedSlot;
  run(() => auction.sim.reveal(BigInt(slot), auction.bids[slot]), slotLabel(slot) + " opened. Only the auctioneer can read its amount.");
});

get("finalize").addEventListener("click", () => {
  if (phaseOf(auction?.sim.ledger()) !== "close") return;
  run(() => {
    const state = auction.sim.ledger();
    return auction.sim.finalize(auction.reserve, readOpenings(state, auction.secret));
  }, "Auction finalized. Switch to Observer to read the public result.");
});

get("cancel").addEventListener("click", () => {
  if (phaseOf(auction?.sim.ledger()) !== "late") return;
  run(() => auction.sim.cancel(), "Auction cancelled. Switch to Observer to read the public result.");
});

get("reset").addEventListener("click", () => {
  run(() => {
    auction = null;
    selectedSlot = 0;
  }, "Simulation reset.");
});

render();
get("lot-image").src = lotImage;
get("workspace").hidden = false;

import("./live-auction.mjs").then(({ start }) => start()).catch((error) => {
  console.warn(error);
  get("live-status").textContent = "Real auctions could not start. Reload the page to try again.";
});
