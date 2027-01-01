// The contract that is open on Midnight's Preview network. The page asks a
// question, and anyone with a Midnight wallet can answer it for real with a
// borrowed card: whoever opened the page, or a friend who got the question as a link.
import { peg } from "./pegs.mjs";
import open from "../data/open-contract.json";
import { connectWallet, findWallets } from "./midnight-wallet.mjs";
import { explain } from "./reasons.mjs";

const $ = (id) => document.getElementById(id);
const KEEP = `eligibility:${open.address}`;
const STEPS = {
  proving: "Making the proof in your browser. It can take a minute.",
  sending: "Approve the fee in your wallet. It never sees the card.",
  waiting: "Your wallet is still finishing its last transaction. Trying again in a minute.",
  submitting: "Sent. Waiting for the network to confirm it.",
};
const toHex = (bytes) => Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
const fromHex = (hex) => Uint8Array.from(hex.match(/../g), (pair) => Number.parseInt(pair, 16));
const say = (text, tone = "") => { $("real-status").textContent = text; $("real-status").dataset.tone = tone; };

// question: { siteId, threshold, nonce }. asked: it came from somebody else, as a link.
let question, asked = false, answered = false, total, cards, api, prover, tools, working = false;

// A link holds the limit and the question's random number, which is all a friend needs.
const written = () => `${question.threshold}.${toHex(question.nonce)}`;
async function readQuestion(text) {
  const [, threshold, nonce] = /^(\d{1,3})\.([0-9a-f]{64})$/.exec(text ?? "") ?? [];
  return Number(threshold) > 0 ? { siteId: await tools.siteIdFor(location.href), threshold: BigInt(threshold), nonce: fromHex(nonce) } : undefined;
}
const kept = () => { try { return sessionStorage.getItem(KEEP); } catch { return null; } };
const keep = () => { try { sessionStorage.setItem(KEEP, written()); } catch { /* Private windows may refuse. */ } };

async function ask(threshold) {
  question = await tools.createRequest(location.href, threshold);
  answered = false;
  keep();
}

async function look() {
  const now = question, { ledger } = await tools.readContract(open.network, open.address);
  if (now === question) answered = tools.isAnswered(ledger, question);
  total = ledger.acceptedCount;
}

const chosen = () => cards[Number(document.querySelector('[name="card"]:checked').value)];

function render() {
  const limit = `${question.threshold}+`;
  $("real-sign").dataset.lit = String(answered);
  $("real-limit").textContent = limit;
  $("real-word").textContent = answered ? "Yes!" : "Waiting";
  $("real-head").textContent = asked ? `A friend asks: are you ${question.threshold} or over?` : "Now do it on Midnight";
  for (const choice of document.querySelectorAll('[name="limit"]')) choice.checked = choice.value === String(question.threshold);
  $("real-limits").hidden = asked;
  $("real-share").hidden = asked || answered;
  $("real-again").hidden = !answered;
  $("real-again").textContent = asked ? "Ask your own question" : "Ask another question";
  $("real-connect").hidden = Boolean(api) || answered;
  $("real-answer").hidden = !api || answered;
  $("real-answer").textContent = `Answer with ${chosen().name}’s card`;
  $("real-seen").textContent = answered ? `Yes, ${question.threshold} or over` : "No answer yet";
  $("real-key").textContent = answered ? toHex(tools.requestKeyOf(question)) : "Nothing";
  $("real-total").textContent = `${total} ${total === 1n ? "question has" : "questions have"} been answered on this contract so far.`;
}

async function busy(text, work) {
  if (working) return;
  working = true;
  const controls = document.querySelectorAll("#real button, #real input");
  controls.forEach((each) => { each.disabled = true; });
  say(text);
  try { await work(); } catch (error) { console.warn(error); say(explain(error), "error"); } finally {
    working = false;
    controls.forEach((each) => { each.disabled = false; });
  }
}

const thanks = () => say(asked ? "Your yes is in. Your friend’s page shows it too, and not whose card it was." : "The sign says yes. Nobody can see which card it came from.");

$("real-answer").addEventListener("click", () => busy("Looking at the contract…", async () => {
  const { name, age, secret } = chosen();
  const [{ call }, { waitFor }] = await Promise.all([import("./send.mjs"), import("./chain.mjs")]);
  say("Loading the proving files, 9 MB.");
  await call({
    api, network: open.network, address: open.address, circuit: "presentEligibility", prover,
    args: [question.siteId, question.threshold, question.nonce, BigInt(open.expiresAtEpoch)],
    privateState: { secret, age }, onStep: (step) => say(STEPS[step]),
  }).catch((error) => {
    // The contract's own rule, run here before there is anything to prove.
    throw /does not meet the threshold/.test(error?.message) ? new Error(`${name}’s card says ${age}, so the contract turned it down. Nothing was sent, and the sign stays dark.`) : error;
  });
  await waitFor(open.network, open.address, (now) => tools.isAnswered(now, question));
  await look();
  render();
  thanks();
}));

$("real-share").addEventListener("click", async () => {
  const link = `${location.origin}${location.pathname}#ask=${written()}`;
  try { await navigator.clipboard.writeText(link); say("Link copied. Send it to somebody with a Midnight wallet and keep this page open. The sign lights up when they answer."); } catch { say(link); }
});
$("real-again").addEventListener("click", () => busy("", async () => {
  if (asked) history.replaceState(null, "", "#real");
  asked = false;
  await ask(Number(question.threshold));
  render();
}));
for (const choice of document.querySelectorAll('[name="limit"]')) choice.addEventListener("change", () => busy("", async () => { await ask(Number(choice.value)); render(); }));

function showCards() {
  const hand = cards.map(({ name, age }, index) => {
    const label = document.createElement("label"), pick = Object.assign(document.createElement("input"), { type: "radio", name: "card", value: String(index), checked: name === "Alice" });
    pick.addEventListener("change", () => { if (!answered) say(""); render(); });
    label.append(pick);
    label.insertAdjacentHTML("beforeend", peg([2, 3, 1, 4, 2, 0, 4, 3][index % 8], [2, 1, 1, 3, 2, 0, 3, 1][index % 8]));
    label.append(Object.assign(document.createElement("b"), { textContent: String(age) }), Object.assign(document.createElement("span"), { textContent: name }));
    return label;
  });
  $("real-cards").append(...hand);
}

function listWallets() {
  const found = findWallets();
  $("real-none").hidden = found.length > 0;
  $("real-wallets").replaceChildren(...found.map((wallet) => {
    const button = Object.assign(document.createElement("button"), { type: "button", className: "button primary", textContent: `Connect ${wallet.name}` });
    button.addEventListener("click", () => busy(`Waiting for ${wallet.name}…`, async () => {
      api = await connectWallet(wallet);
      render();
      say("Connected. Pick a card and answer.");
      // Fetched now, so that the answer itself starts sooner.
      prover ??= (await import("./prover.mjs")).openProver();
      prover.lookupKey("presentEligibility").catch(() => {});
    }));
    return button;
  }));
}

export async function start() {
  const friend = location.hash.startsWith("#ask=") && location.hash.slice(5);
  if (friend) $("real").scrollIntoView({ behavior: "instant" });
  const [request, chain, { practiceCards }] = await Promise.all([import("./site-request.mjs"), import("./chain.mjs"), import("./practice-cards.mjs")]);
  tools = { ...request, ...chain };
  cards = await practiceCards(open);
  showCards();
  $("real-address").textContent = open.address;
  if (friend) question = await readQuestion(friend);
  asked = Boolean(question);
  question ??= await readQuestion(kept());
  if (!question) await ask(21);
  listWallets();
  // Wallets can add themselves a moment after the page loads.
  setTimeout(() => { if (!api) listWallets(); }, 1000);
  try { await look(); } catch (error) { console.warn(error); say("The test network can’t be reached right now. Try again later.", "error"); return; }
  $("real-live").hidden = false;
  say("");
  render();
  setInterval(() => {
    if (document.hidden || working || answered) return;
    look().then(() => { render(); if (answered) say("Somebody answered. The sign says yes, and not who it was."); }, () => {});
  }, 8_000);
}
