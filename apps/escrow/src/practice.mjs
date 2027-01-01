import { machine } from "./run.mjs";
import { openSimulator } from "./browser-simulator.js";

const $ = (id) => document.getElementById(id);
const still = matchMedia("(prefers-reduced-motion: reduce)");
const PRICE = 500;
const run = machine($("machine"), still);
const moves = $("moves"), split = $("split"), share = $("share");
let job, busy = true;

const tell = (title, text) => { $("job-title-now").textContent = title; $("practice-status").textContent = text; };
function numbers() {
  const part = Number(share.value);
  $("share-now").textContent = `${part} for the freelancer, ${PRICE - part} back to the client`;
}
share.addEventListener("input", numbers);

// [who, what, action, is it the obvious next move?]
function offer(list, canSplit = false) {
  split.hidden = !canSplit;
  moves.replaceChildren(...list.map(([who, label, act, main]) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = `move ${who}${main ? " main" : ""}`;
    const name = document.createElement("small");
    name.textContent = { client: "Client", freelancer: "Freelancer", arbiter: "Arbiter", clock: "Nobody" }[who];
    button.append(name, " ", label);
    button.addEventListener("click", () => press(act));
    return button;
  }));
}
async function press(act) {
  if (busy) return;
  busy = true;
  const inside = moves.contains(document.activeElement) || split.contains(document.activeElement);
  for (const button of $("controls").querySelectorAll("button")) button.disabled = true;
  try {
    await act();
  } catch (error) {
    tell("That didn’t work", error.message);
    offer([["client", "Start a new job", begin, true]]);
  } finally {
    busy = false;
    for (const button of $("controls").querySelectorAll("button")) button.disabled = false;
    if (inside) moves.querySelector("button")?.focus({ preventScroll: true });
    others();
  }
}

// What a stranger gets from the public record in each phase.
const SEEN = {
  Open: "a job and its deadlines. No price, and no names.",
  Funded: "that money went in. Not how much, or whose.",
  Delivered: "that something was handed over. Not what.",
  Disputed: "that there’s an argument. Not what about.",
  Released: "that the freelancer got paid. Not how much.",
  Refunded: "that the money went back. Not how much.",
  Split: "that it was split. Not how.",
};
function others() {
  const { phase, offerFrom } = job.snapshot();
  $("others").textContent = ["Funded", "Delivered", "Disputed"].includes(phase) && offerFrom ? "that there’s an offer to split. Not the numbers." : SEEN[phase];
}

async function begin() {
  job = await openSimulator();
  await job.createEscrow();
  run.reset();
  share.value = "300";
  numbers();
  tell("One logo, for 500", "The client wants a logo. The freelancer wants to know the money is real before drawing anything.");
  offer([["client", "Let the money go", fund, true]]);
  others();
}
async function fund() {
  await job.fund();
  await run.drop();
  waiting();
}

// Where things stand, from the contract's own phase.
function waiting() {
  const { phase } = job.snapshot();
  if (phase === "Funded") {
    tell("The money’s in the middle", "The ring shut behind it. Neither side can take it out alone, so the freelancer can start.");
    offer([["freelancer", "Hand over the logo", deliver, true], ["freelancer", "Give up the job", () => end(() => job.freelancerRefund(), "client", "The freelancer handed the job back, so the client gets all of it.")],
      ["client", "Call the arbiter", argue], ["clock", "No logo by the deadline", tooLate]], true);
  } else if (phase === "Delivered") {
    tell("The logo’s here", "The contract knows it came in time. It can’t tell if it’s any good. That’s up to the client.");
    offer([["client", "Pay the freelancer", () => end(() => job.acceptRelease(), "freelancer", "The client said yes and the ring opened once, to the red side. It can’t open again."), true],
      ["client", "Call the arbiter", argue], ["clock", "The client never answers", tooLate]], true);
  } else {
    tell("The arbiter steps in", "This person was named before the job started. They decide who gets it, or one of you gives in first.");
    offer([["arbiter", "Pay the freelancer", () => end(() => job.resolveDispute(true), "freelancer", "The arbiter looked at it and sided with the freelancer."), true],
      ["arbiter", "Send it back", () => end(() => job.resolveDispute(false), "client", "The arbiter looked at it and sided with the client."), true],
      ["client", "Give in", () => end(() => job.acceptRelease(), "freelancer", "The client gave in. No need for the arbiter after all.")],
      ["freelancer", "Give in", () => end(() => job.freelancerRefund(), "client", "The freelancer gave in. No need for the arbiter after all.")],
      ["clock", "The arbiter never answers", tooLate]], true);
  }
}
async function deliver() {
  await job.claimDelivery();
  run.arrive();
  waiting();
}
async function argue() {
  await job.clientDispute();
  run.argue();
  waiting();
}
async function end(action, side, text) {
  await action();
  const { phase } = job.snapshot();
  if (phase !== (side === "client" ? "Refunded" : "Released")) throw new Error("The contract ended the job another way.");
  await run.pay(side);
  finish(side === "client" ? "Back to the client" : "The freelancer gets paid", text);
}
// Nobody does anything until the deadline. Then anyone at all can set it off.
async function tooLate() {
  const { phase, deliveryDeadline, reviewDeadline, resolveDeadline } = job.snapshot();
  const until = { Funded: deliveryDeadline, Delivered: reviewDeadline, Disputed: resolveDeadline }[phase];
  while (job.snapshot().time < until) job.advanceTime();
  await run.later();
  await job.settleOverdue();
  const side = job.snapshot().phase === "Released" ? "freelancer" : "client";
  await run.pay(side);
  finish(side === "client" ? "Back to the client" : "The freelancer gets paid", {
    Funded: "The deadline passed with no logo, so the money goes home.",
    Delivered: "The client had time to object and didn’t, so the freelancer gets paid.",
    Disputed: side === "client" ? "It ends as if nobody had argued. There was no logo, so the money goes home." : "It ends as if nobody had argued. The logo was there, so the freelancer gets paid.",
  }[phase]);
}
$("offer-split").addEventListener("click", () => press(async () => {
  const part = Number(share.value);
  await job.offerSplit("client", part);
  tell("The client offers to share", `${part} for the freelancer and ${PRICE - part} back. Only the two of them can read those numbers.`);
  offer([["freelancer", "Shake on it", async () => {
    await job.acceptSplit("freelancer");
    await run.split(part / PRICE);
    finish("They met in the middle", `The marble broke in two: ${part} for the freelancer, ${PRICE - part} for the client.`);
  }, true], ["client", "Take the offer back", async () => { await job.withdrawSplit("client"); waiting(); }]]);
}));
function finish(title, text) {
  tell(title, text);
  offer([["client", "Run another job", begin, true]]);
}

// Each trick gets a job of its own and the same contract.
async function jobAt(phase) {
  const fresh = await openSimulator();
  await fresh.createEscrow();
  await fresh.fund();
  if (phase === "Delivered") await fresh.claimDelivery();
  return fresh;
}
async function refused(action, expected) {
  let message = "";
  try { await action(); } catch (error) { message = error.message; }
  if (!message) throw new Error("The contract let that through.");
  if (!expected.test(message)) throw new Error(message);
}
const TRICKS = {
  async grab() {
    const fresh = await jobAt("Funded");
    await refused(() => fresh.clientTakesBack(), /Freelancer authorization required/);
    return "Once somebody has the job, only they can hand it back. Otherwise the client waits for the deadline.";
  },
  async early() {
    const fresh = await jobAt("Delivered");
    await refused(() => fresh.freelancerPaysSelf(), /Client authorization required/);
    return "Paying out is the client’s move. If the client goes quiet, the deadline does it.";
  },
  async twice() {
    const fresh = await jobAt("Delivered");
    await fresh.acceptRelease();
    await refused(() => fresh.freelancerRefund(), /nothing to refund/);
    return "The ring opened to the red side. There’s no money left in it, and no second gap.";
  },
  async late() {
    const fresh = await jobAt("Funded");
    fresh.advanceTime();
    await refused(() => fresh.claimDelivery(), /Delivery deadline has passed/);
    return "The network’s own clock decides, not the one on your computer.";
  },
  async terms() {
    const fresh = await jobAt("Delivered");
    await fresh.offerSplit("client", 300);
    await refused(() => fresh.acceptSplit("freelancer", 400), /do not match the open offer/);
    return "Shaking on 400 when the offer was 300 does nothing. Both have to mean the same numbers.";
  },
  async judge() {
    const fresh = await jobAt("Delivered");
    await fresh.clientDispute();
    await refused(() => fresh.clientPlaysArbiter(), /Arbiter authorization required/);
    return "The arbiter was named when the job started. Nobody can slip into the hat later.";
  },
};
const RING = `<svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="56" fill="#f8f4ea"/><circle cx="60" cy="60" r="36" fill="none" stroke="#14120f" stroke-width="14"/><circle cx="60" cy="77" r="11" fill="url(#gold)"/></svg>`;
for (const tile of document.querySelectorAll("[data-trick]")) {
  const button = tile.querySelector("button");
  tile.querySelector(".lock").innerHTML = RING;
  button.disabled = false;
  button.addEventListener("click", async () => {
    button.disabled = true;
    tile.classList.remove("held");
    let text, held = true;
    try { text = await TRICKS[tile.dataset.trick](); } catch (error) { text = error.message; held = false; }
    tile.querySelector(".outcome").textContent = text;
    void tile.offsetWidth; // so the ring rattles again
    tile.classList.toggle("held", held);
    button.disabled = false;
  });
}

begin().then(() => { busy = false; }).catch((error) => {
  $("boot-status").textContent = `Could not start the contract simulator. ${error.message}`;
  $("boot-status").hidden = false;
});
