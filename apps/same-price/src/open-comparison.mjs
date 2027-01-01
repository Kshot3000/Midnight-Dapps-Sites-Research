// The comparison that is open on Midnight's Preview network. Anyone with a
// Midnight wallet can answer it for real. The visitor borrows a practice receipt
// that is already in the contract, because adding one needs a 181 MB proving file.
import demo from "../data/demo.json";
import open from "../data/open-comparison.json";
import { chart } from "./chart.mjs";
import { money, standing } from "./compare.mjs";
import { connectWallet, findWallets } from "./midnight-wallet.mjs";
import { explain } from "./reasons.mjs";

const $ = (id) => document.getElementById(id);
const shop = demo.shops.find(({ domain }) => domain === open.shop);
const STEPS = {
  proving: "Making the proof in your browser. It can take a minute.",
  sending: "Approve the fee in your wallet. It never sees your price.",
  waiting: "Your wallet is still finishing its last transaction. Trying again in a minute.",
  submitting: "Sent. Waiting for the network to confirm it.",
};
const say = (text, bad = false) => { $("real-status").textContent = text; $("real-status").classList.toggle("bad", bad); };

let round, receipts, state, mine, api, prover, working = false;

// Which receipt you borrowed, so that the page still knows it after a reload.
const KEEP = () => `sameprice:${open.address}:${open.rounds.length}`;
let answered = -1;
const kept = () => { try { return Number(localStorage.getItem(KEEP()) ?? answered); } catch { return answered; } };
const keep = (index) => { answered = index; try { localStorage.setItem(KEEP(), String(index)); } catch { /* Private windows may refuse. */ } };

async function look() {
  const [{ readContract }, { practiceReceipts, currentRound, whatIsLeft }, { readLedger }] = await Promise.all([import("./chain.mjs"), import("./borrow.mjs"), import("./contract.mjs")]);
  const ledger = (await readContract(open.network, open.address)).ledger;
  round ??= currentRound(open, demo);
  receipts ??= await practiceReceipts(open, demo);
  const same = (id) => (entry) => entry.id.every((byte, i) => byte === id[i]);
  const all = readLedger(ledger);
  state = { left: receipts.map((receipt) => whatIsLeft(receipt, round, ledger)), comparison: all.comparisons.find(same(round.comparison)), claim: all.claims.find(same(round.claim)) };
  if (!state.comparison) throw new Error("This round isn’t open yet.");
  // Stay with the receipt on screen, or after a reload with the one you answered with.
  const now = state.left.find(({ index }) => index === (mine?.index ?? kept()));
  mine = now?.added && (!now.counted || now.index === kept()) ? now : pick();
}

function pick() {
  const free = state.left.filter(({ index, added, counted }) => added && !counted && index !== mine?.index);
  return free[crypto.getRandomValues(new Uint32Array(1))[0] % free.length];
}

function render() {
  const { comparison, claim } = state, people = comparison.counts.reduce((sum, count) => sum + count, 0);
  chart($("real-chart"), comparison, mine?.counted ? mine.bar : -1);
  $("real-people").textContent = `${people} ${people === 1 ? "person has" : "people have"} compared a ${shop.label.toLowerCase()} here. Everyone sees the prices, and nobody sees who paid them.`;
  const proven = claim.supporters >= claim.needed;
  $("real-claim-note").textContent = proven ? `Proven: ${claim.supporters} people paid over ${money(claim.overCents)}. Nobody knows who.` : `${claim.supporters} of ${claim.needed} people have proven they paid over ${money(claim.overCents)}.`;

  $("real-paper").hidden = !mine;
  $("real-empty").hidden = Boolean(mine);
  if (mine) {
    $("real-number").textContent = `Receipt ${mine.receipt.number}`;
    $("real-price").textContent = (mine.receipt.cents / 100).toFixed(2);
  }
  const again = state.left.some(({ index, added, counted }) => added && !counted && index !== mine?.index);
  $("real-other").hidden = !mine || !again;
  $("real-other").textContent = mine?.counted ? "Borrow another receipt" : "Take a different receipt";
  const place = mine?.counted && standing(comparison.counts, mine.bar);
  $("real-answer").textContent = !place ? "" : !place.total ? "You’re the first to compare" : place.percentAbove >= 50 ? `You paid more than ${place.percentAbove}% of people` : `${place.percentBelow}% of people paid more than you`;
  $("real-answer").hidden = !place;

  $("real-connect").hidden = Boolean(api) || !mine;
  $("real-count").hidden = !api || !mine || mine.counted;
  $("real-join").hidden = !api || !mine?.counted || mine.joined || !mine.canJoin;
  $("real-join").textContent = `Prove I paid over ${money(claim.overCents)}`;
}

async function busy(text, work) {
  if (working) return;
  working = true;
  const buttons = document.querySelectorAll("#real button");
  buttons.forEach((each) => { each.disabled = true; });
  say(text);
  try { await work(); } catch (error) { console.warn(error); say(explain(error), true); } finally { working = false; buttons.forEach((each) => { each.disabled = false; }); }
}

async function send(circuit, args, done, thanks) {
  const [{ call }, { waitFor }, { whatIsLeft }] = await Promise.all([import("./send.mjs"), import("./chain.mjs"), import("./borrow.mjs")]);
  say("Loading the proving files, 8 MB.");
  await call({
    api, network: open.network, address: open.address, circuit, args, prover,
    privateState: { secret: mine.secret, details: mine.details },
    onStep: (step) => { if (step === "submitting") keep(mine.index); say(STEPS[step]); },
  });
  await waitFor(open.network, open.address, (now) => whatIsLeft(mine, round, now)[done]);
  await look();
  render();
  say(thanks);
}

$("real-count").addEventListener("click", () => busy("Looking at the contract…", async () => {
  // Somebody may have used this receipt while you were reading.
  const chosen = mine.index;
  await look();
  render();
  if (mine?.index !== chosen) throw new Error("Someone else just used that receipt. Here is another one.");
  await send("countPrice", [round.comparison, BigInt(mine.bar)], "counted", "Your price is in the picture, and only its range is public.");
  $("real-answer").focus();
}));
$("real-join").addEventListener("click", () => busy("Looking at the contract…", () => send("joinClaim", [round.claim], "joined", "You’re in. Nobody can tell which price was yours.")));
$("real-other").addEventListener("click", () => { mine = pick() ?? mine; say(""); render(); });

function listWallets() {
  const found = findWallets();
  $("real-none").hidden = found.length > 0;
  $("real-wallets").replaceChildren(...found.map((wallet) => {
    const button = Object.assign(document.createElement("button"), { type: "button", className: "primary", textContent: `Connect ${wallet.name}` });
    button.addEventListener("click", () => busy(`Waiting for ${wallet.name}…`, async () => {
      api = await connectWallet(wallet);
      render();
      say(mine?.counted ? "Connected." : "Connected. Now compare the price on the receipt.");
      // Fetched now, so that the answer itself starts sooner.
      prover ??= (await import("./prover.mjs")).openProver();
      prover.lookupKey(mine?.counted ? "joinClaim" : "countPrice").catch(() => {});
    }));
    return button;
  }));
}

export async function start() {
  $("real-shop").textContent = shop.name;
  $("real-item").textContent = shop.label;
  $("real-address").textContent = open.address;
  listWallets();
  // Wallets can add themselves a moment after the page loads.
  setTimeout(() => { if (!api) listWallets(); }, 1000);
  try { await look(); $("real-live").hidden = false; say(""); render(); } catch (error) { console.warn(error); say("The test network can’t be reached right now. Try again later.", true); return; }
  setInterval(() => { if (!document.hidden && !working) look().then(render, () => {}); }, 20_000);
}
