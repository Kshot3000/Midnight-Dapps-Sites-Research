// The practice saleroom: you bid against four made-up people, on the real contract, in this tab.
import { handoffKey, openSimulator, randomScalar, readOpenings, reserveCommitment } from "./simulator.mjs";
import { gavel, paddle, sealedBids, stone } from "./props.mjs";

const $ = (id) => document.getElementById(id);
const hex = (bytes) => Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
const calm = matchMedia("(prefers-reduced-motion: reduce)");
const wait = (time) => new Promise((resolve) => setTimeout(resolve, calm.matches ? 0 : time));
const CLOSES = 60, OPENED = 120, LAST = 180; // Seconds on a pretend clock.

const nonce = () => crypto.getRandomValues(new Uint8Array(32));
const between = (low, high) => low + crypto.getRandomValues(new Uint32Array(1))[0] % (high - low + 1);
const bidOf = (amount) => ({ amount: BigInt(amount), nonce: nonce() });

/** A new auction with its own contract. The lowest price stays with the auctioneer. */
async function openRoom(lowest) {
  const auctionId = nonce(), secret = randomScalar(), reserve = bidOf(lowest);
  const sim = await openSimulator({
    auctionId, commitDeadline: BigInt(CLOSES), revealDeadline: BigInt(OPENED), finalizeDeadline: BigInt(LAST),
    auctioneerKey: handoffKey(secret), depositUnits: 100n, reserveDigest: reserveCommitment(auctionId, reserve.amount, reserve.nonce),
  });
  const bids = [];
  return {
    bids, reserve, sim,
    async bid(amount) { const bid = bidOf(amount); await sim.commit(bid); bids.push(bid); },
    read: () => readOpenings(sim.ledger(), secret),
    finalize(openings) { return sim.finalize(reserve, openings ?? readOpenings(sim.ledger(), secret)); },
  };
}

// ---- The evening ------------------------------------------------------------------------

let room, phase = "bid", busy = false;
const ME = 4; // Four others bid first, so yours is the fifth.

function render() {
  const state = room.sim.ledger();
  const winner = state.hasWinner ? room.bids.findIndex((_, slot) => hex(state.bids.lookup(BigInt(slot))) === hex(state.winningCommitment)) : -1;
  $("floor").dataset.phase = phase;
  $("paddles").replaceChildren(...room.bids.map((_, slot) => {
    const place = BigInt(slot), look = !state.finalized ? (state.opened.member(place) ? "opened" : "sealed") : slot === winner ? "won" : state.forfeited.member(place) ? "forfeited" : "lost";
    return paddle({ number: slot + 1, state: look, mine: slot === ME, price: look === "won" ? String(state.clearingPrice) : "", words: { sealed: "Sealed", opened: "For the auctioneer only", won: "Sold", lost: "Never read out", forfeited: "Lost their deposit" }[look] });
  }));
  $("slip").hidden = phase !== "bid";
  $("close-bidding").hidden = phase !== "sealed";
  $("bring-down").hidden = phase !== "opened";
  $("another").hidden = phase !== "sold";
  $("book").hidden = phase === "bid" || phase === "sealed";
  if (phase === "opened") {
    $("book-list").replaceChildren(...room.read().map((opening, slot) => Object.assign(document.createElement("li"), { textContent: `${slot === ME ? "You" : `No. ${slot + 1}`}: ${opening.amount}` })));
    $("book-lowest").textContent = `Won’t sell for less than ${room.reserve.amount}.`;
  }
  const count = Number(state.bidCount);
  $("room-knows").textContent = state.finalized ? winner >= 0 ? `No. ${winner + 1} won, at ${state.clearingPrice} credits` : "Nobody reached the lowest price" : `${count} sealed bids, and no amounts`;
  $("desk-knows").textContent = phase === "bid" || phase === "sealed" ? "The lowest price they’ll take. Not one bid yet" : "Every bid that was opened";
  $("nobody-knows").textContent = state.finalized ? "What the losers bid, unless the auctioneer tells" : "Your number. It hasn’t left this page";
  if (state.finalized) return winner;
}

const say = (text, bad = false) => { $("evening-status").textContent = text; $("evening-status").toggleAttribute("data-error", bad); };

async function act(work) {
  if (busy) return;
  busy = true;
  const controls = document.querySelectorAll("#evening-desk button");
  for (const control of controls) control.disabled = true;
  try { await work(); } catch (error) { say(`That didn’t work. ${error.message}`, true); } finally {
    for (const control of controls) control.disabled = false;
    busy = false;
  }
}

async function begin() {
  room = await openRoom(between(40, 60));
  for (let other = 0; other < ME; other += 1) await room.bid(between(45, 95));
  phase = "bid";
  render();
  say("Four people have bid already. Their paddles are sealed.");
}

$("slip").addEventListener("submit", (event) => {
  event.preventDefault();
  act(async () => {
    const amount = $("amount").valueAsNumber;
    await room.bid(amount);
    phase = "sealed";
    render();
    say(`Your ${amount} is sealed. The room can see that you bid, and nothing else.`);
    $("amount").value = "";
  });
});

$("close-bidding").addEventListener("click", () => act(async () => {
  say("Everyone hands the auctioneer the key to their bid…");
  room.sim.advanceTo(CLOSES);
  for (const [slot, bid] of room.bids.entries()) {
    await room.sim.reveal(BigInt(slot), bid);
    render();
    await wait(260);
  }
  phase = "opened";
  render();
  say("Now the auctioneer can read all five. You and the others still can’t.");
}));

$("bring-down").addEventListener("click", () => act(async () => {
  room.sim.advanceTo(OPENED);
  $("floor").classList.add("knock");
  await wait(620);
  await room.finalize();
  phase = "sold";
  const winner = render();
  $("floor").classList.remove("knock");
  const price = room.sim.ledger().clearingPrice;
  say(winner === ME ? `Sold to you for ${price}. The contract checked that no opened bid was higher.` : winner >= 0 ? `Sold to no. ${winner + 1} for ${price}. You were outbid, and the room never hears your number.` : "No sale. Nobody reached the auctioneer’s lowest price, and no bid is read out.");
}));

$("another").addEventListener("click", () => act(async () => { await begin(); $("amount").focus({ preventScroll: true }); }));

// ---- Five ways to cheat. Each gets a room of its own -----------------------------------------

const refused = async (attempt, reason) => {
  try { await attempt(); } catch (error) { if (reason.test(error.message)) return; throw error; }
  throw new Error("The contract let it through.");
};
async function sealedRoom(...amounts) {
  const fresh = await openRoom(40);
  for (const amount of amounts) await fresh.bid(amount);
  fresh.sim.advanceTo(CLOSES);
  return fresh;
}
const CHEATS = {
  async swap() {
    const fresh = await sealedRoom(50, 80);
    await refused(() => fresh.sim.reveal(0n, { ...fresh.bids[0], amount: 81n }), /does not match accepted bid/);
    return ["Refused", "The seal only fits the 50 you first wrote."];
  },
  async late() {
    const fresh = await sealedRoom(50, 80);
    await refused(() => fresh.bid(81), /Commit window is closed/);
    return ["Refused", "Bidding is over, and the contract keeps the clock."];
  },
  async friend() {
    const fresh = await sealedRoom(60, 90);
    for (const [slot, bid] of fresh.bids.entries()) await fresh.sim.reveal(BigInt(slot), bid);
    fresh.sim.advanceTo(OPENED);
    await refused(() => fresh.finalize([fresh.read()[0]]), /supply every accepted opening/);
    return ["Refused", "The auctioneer has to show the contract every opened bid, so the 90 can’t go missing."];
  },
  async silent() {
    const fresh = await sealedRoom(70, 99);
    await fresh.sim.reveal(0n, fresh.bids[0]);
    fresh.sim.advanceTo(OPENED);
    await fresh.finalize();
    const state = fresh.sim.ledger();
    if (!state.forfeited.member(1n) || state.clearingPrice !== 70n) throw new Error("The contract let it through.");
    return ["Deposit lost", "The 99 that was never opened is out. The 70 wins."];
  },
  async vanish() {
    const fresh = await sealedRoom(70, 80);
    fresh.sim.advanceTo(LAST);
    await refused(() => fresh.finalize(), /Too late to finalize/);
    await fresh.sim.cancel();
    if (!fresh.sim.ledger().cancelled || fresh.sim.ledger().forfeited.size() !== 0n) throw new Error("The contract let it through.");
    return ["Called off", "Any bidder can end it, and nobody loses a deposit."];
  },
};

async function cheat(card) {
  const button = card.querySelector("button"), outcome = card.querySelector(".outcome");
  button.disabled = true;
  card.classList.remove("struck");
  outcome.textContent = "Trying…";
  try {
    const [verdict, text] = await CHEATS[card.dataset.cheat]();
    card.classList.add("struck");
    await wait(320);
    card.querySelector(".verdict").textContent = verdict;
    outcome.textContent = text;
  } catch (error) { outcome.textContent = `That didn’t work. ${error.message}`; } finally { button.disabled = false; }
}

export async function start() {
  $("stone").innerHTML = stone;
  $("gavel").innerHTML = gavel;
  $("sealed-bids").innerHTML = sealedBids;
  for (const card of document.querySelectorAll("[data-cheat]")) {
    card.querySelector(".mallet").innerHTML = gavel.replaceAll(/<defs>[\s\S]*?<\/defs>/g, "");
    card.querySelector("button").addEventListener("click", () => cheat(card));
  }
  await begin();
  for (const control of document.querySelectorAll("#evening-desk button, [data-cheat] button")) control.disabled = false;
}
