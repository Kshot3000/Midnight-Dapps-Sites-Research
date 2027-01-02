import { bytesToHex } from "@noble/hashes/utils.js";
import run from "../live/last-run-preview.json";
import snapshotUrl from "../data/preprod-333.json?url";
import { TESTNET, stakeAddress } from "./cardano.mjs";
import { CHOICES } from "./choices.mjs";
import { LABELS, bars, make, number } from "./parts.mjs";
import { drawRosettes } from "./guilloche.mjs";
import { practiceSign, practiceWallet } from "./made-up.mjs";
import { QUESTION } from "./practice.mjs";
import { questionId } from "./question.mjs";
import { connect, findWallets } from "./wallet.mjs";

const $ = (id) => document.getElementById(id);
const PRETEND = 1000n;
const short = (text, head = 14, tail = 5) => `${text.slice(0, head)}…${text.slice(-tail)}`;

// The ballot box in the opening is an extra. The page works the same without it.
if (document.documentElement.matches(".has-3d:not(.pictures)")) {
  import("./engraving.mjs").then(({ openEngraving }) => openEngraving($("hero"))).catch((error) => {
    console.warn("The 3D opening did not start.", error);
    dispatchEvent(new Event("no-3d"));
  });
}

// ---- The contract, in a worker -----------------------------------------------------

let worker, waiting, started, jobs = 0;
function startWorker() {
  worker?.terminate();
  waiting = new Map();
  const mine = worker = new Worker(new URL("./practice.worker.mjs", import.meta.url), { type: "module" });
  let loaded, failed;
  started = new Promise((resolve, reject) => { loaded = resolve; failed = reject; });
  mine.addEventListener("message", ({ data }) => {
    if (mine !== worker) return;
    if (data.ready) return loaded();
    if (data.record) return showRecord(data.record);
    const job = waiting.get(data.id);
    waiting.delete(data.id);
    if (data.error) job.reject(new Error(data.error)); else job.resolve(data.value);
  });
  mine.addEventListener("error", () => {
    const error = new Error("This browser could not run the contract. Try a current Chrome, Firefox or Safari.");
    failed(error);
    for (const job of waiting.values()) job.reject(error);
  });
}
const ask = (job, input) => started.then(() => new Promise((resolve, reject) => { waiting.set(++jobs, { resolve, reject }); worker.postMessage({ id: jobs, job, input }); }));

// ---- Stages --------------------------------------------------------------------------

const stages = ["door", "booth", "count", "result"];
const show = (stage) => stages.forEach((name) => { $(`stage-${name}`).hidden = name !== stage; });
const calm = matchMedia("(prefers-reduced-motion: reduce)");

// A folded, locked ballot flies from the paper into the slot of the box.
function post() {
  if (calm.matches) return;
  const from = document.querySelector("#try .ballot").getBoundingClientRect(), slot = document.querySelector("#box .slot").getBoundingClientRect();
  const slip = make("span", { className: "slip", ariaHidden: "true" });
  document.body.append(slip);
  const x = from.left + from.width / 2, y = Math.min(Math.max(from.top + from.height / 2, 120), innerHeight - 120), toX = slot.left + slot.width / 2, toY = slot.top + slot.height / 2;
  const at = (left, top, more = "") => `translate(${left}px, ${top}px) translate(-50%, -50%) ${more}`;
  slip.animate([
    { transform: at(x, y, "scale(2.4, 3) rotate(-2deg)"), opacity: 0 },
    { transform: at(x, y, "scale(1.5) rotate(3deg)"), opacity: 1, offset: .3 },
    { transform: at(toX, toY - 90, "rotate(-5deg)"), offset: .72, easing: "ease-in" },
    { transform: at(toX, toY - 40, "rotate(0) scaleY(1)"), clipPath: "inset(0 0 0 0)", offset: .82 },
    { transform: at(toX, toY + 34, "rotate(0)"), clipPath: "inset(0 0 100% 0)" },
  ], { duration: 1150, easing: "cubic-bezier(.3, .7, .2, 1)" }).finished.finally(() => slip.remove());
}
const say = (text, bad = false) => { $("status").textContent = text; $("status").classList.toggle("bad", bad); };
const plain = (error) => error.message.replace(/^failed assert: /, "");

async function busy(text, work) {
  const buttons = document.querySelectorAll("#try .ballot button");
  buttons.forEach((each) => { each.disabled = true; });
  say(text);
  try { await work(); } catch (error) { say(plain(error), true); } finally { buttons.forEach((each) => { each.disabled = false; }); }
}

async function amountFor({ tag, hash }) {
  if (tag !== TESTNET) return undefined;
  try {
    const { accounts } = await (await fetch(snapshotUrl)).json();
    const found = accounts.find(([id]) => id === bytesToHex(hash));
    return found && BigInt(found[1]);
  } catch { return undefined; }
}

let own;
async function enter(account, sign, ada, source) {
  own = stakeAddress(account.hash, account.tag);
  startWorker();
  const text = await ask("open", { tag: account.tag, hash: account.hash, ada });
  await ask("signIn", await sign(text));
  $("stub").textContent = `${short(own)} · ${number(ada)} ADA`;
  show("booth");
  say(source === "practice" ? "Signed in with a made-up wallet." : source === "pretend" ? `Your signature is real. The ADA is pretend: ${number(ada)} for practice.` : "Signed in. Your signature checked out.");
}

function useWallet(wallet) {
  return busy(`Waiting for ${wallet.name}…`, async () => {
    const account = await connect(wallet.id);
    const ada = await amountFor(account);
    await enter(account, async (text) => { say("Approve the signature in your wallet. It only signs a text."); return account.sign(text); }, ada ?? PRETEND, ada ? "real" : "pretend");
    if (ada) say(`Your signature is real, and so is your stake: ${number(ada)} test ADA in Preprod epoch 333.`);
  });
}

$("practice-wallet").addEventListener("click", () => busy("Signing in…", () => {
  const you = practiceWallet(PRETEND);
  return enter(you, async (text) => practiceSign(you, text), PRETEND, "practice");
}));

// Off until the contract's code has loaded, so an early click isn't lost.
$("practice-wallet").disabled = false;

$("stage-booth").addEventListener("submit", (event) => {
  event.preventDefault();
  const choice = new FormData(event.currentTarget).get("choice");
  if (!choice) return say("Mark one box first.", true);
  busy("Sealing your vote. The others are voting too.", async () => {
    await ask("vote", choice);
    $("sealed-note").textContent = `You voted ${LABELS[choice]}. Look at the public record: one of those seven ballots is yours, and nothing there says which one or what’s in it.`;
    show("count");
    post();
    say("Your vote is in.");
  });
});
$("again").addEventListener("click", () => busy("Trying…", () => ask("voteAgain", "yes")));
$("count").addEventListener("click", () => busy("Adding up the locked votes…", async () => {
  const totals = await ask("count");
  $("bars").replaceChildren(bars(totals));
  $("result-note").textContent = "The contract added up seven locked votes, weighted by ADA. Two of the three keepers unlocked the sums. No single vote was opened.";
  show("result");
  say("");
}));
$("restart").addEventListener("click", () => {
  worker?.terminate();
  $("stage-booth").reset();
  $("stub").textContent = "Not signed in";
  $("record").replaceChildren(make("p", { className: "empty", textContent: "Nothing yet. Sign in and watch what the public record shows." }));
  known.clear();
  show("door");
  say("");
});

// ---- The public record -------------------------------------------------------------------

const known = new Set();
const row = (id, left, right) => {
  const item = make("li", { className: known.has(id) ? "" : "new" }, make("span", { textContent: left }), right);
  known.add(id);
  return item;
};
function showRecord({ signedIn, ballots, result }) {
  const parts = [
    make("h3", { textContent: "Signed in" }),
    make("ul", {}, ...signedIn.map(({ address, ada }) => row(address, `${short(address)}${address === own ? " (you)" : ""}`, make("span", { textContent: `${number(ada)} ADA` })))),
  ];
  if (ballots.length) parts.push(
    make("h3", { textContent: "Ballots" }),
    make("ul", { className: "slips" }, ...ballots.map(({ marker, sealed }) => row(marker, `${marker.slice(0, 8)} ${sealed.map((part) => part.slice(0, 5)).join(" ")}`,
      make("span", {}, make("span", { className: "redacted", textContent: "abstain", ariaHidden: "true" }), make("span", { className: "visually-hidden", textContent: "locked" }))))),
  );
  if (result) parts.push(make("h3", { textContent: "Result" }), make("ul", {}, ...CHOICES.map((choice) => row(`result-${choice}`, LABELS[choice], make("span", { textContent: `${number(result[choice])} ADA` })))));
  $("record").replaceChildren(...parts);
}

// ---- The test network -----------------------------------------------------------------------

async function showNetwork() {
  $("net-note").hidden = false;
  $("net-note").textContent = `Question: “${run.question}” The voters were five practice wallets added to a real list of ${number(run.realWallets)} wallets that had test ADA staked on Cardano’s Preprod network. Contract ${run.address}`;
  try {
    const { readBallot } = await import("./chain.mjs");
    const state = await readBallot(run.address);
    if (bytesToHex(state.question) !== bytesToHex(questionId(run.question))) throw new Error("A different ballot");
    $("net-status").textContent = `${state.voters} practice wallets signed in, set up with ${number(state.ada)} pretend ADA between them. All ${state.ballots} ballots are still locked, and this is the total the contract accepted.`;
    if (state.result) {
      $("net-bars").replaceChildren(bars(state.result));
      $("check").hidden = false;
    }
  } catch {
    $("net-status").textContent = "The test network can’t be reached right now. Try again later.";
  }
}

// ---- Checking that count -----------------------------------------------------------------------

const listed = number(run.realWallets + run.practiceVoters.length);
const STEPS = {
  ballots: { wait: "Adding them together again…", good: "Your browser added every locked ballot together and got the contract’s own sum. None was left out, and none was opened.", bad: "They don’t add up to the contract’s sum." },
  totals: { wait: "Waiting…", good: "Locking the published totals again gives exactly that sum. Any other totals would not.", bad: "They don’t give the contract’s sum." },
  list: { wait: "Waiting…", good: `Every voter’s ADA is on the list of ${listed} wallets, and hashing the whole list gives the fingerprint in the contract. The list comes from Cardano’s public data, and the source code shows how to build it again.`, bad: "The list doesn’t match the contract." },
};
let checker;
function setStep(name, state, text) {
  const item = document.querySelector(`[data-step="${name}"]`);
  item.className = state;
  item.querySelector("p").textContent = text;
}
function endCheck(text) {
  checker?.terminate();
  checker = undefined;
  for (const item of document.querySelectorAll("[data-step].wait")) setStep(item.dataset.step, "", "Not checked.");
  $("check-wrong").hidden = true;
  $("check-status").textContent = text;
  $("check-start").disabled = false;
  $("check-start").textContent = "Check again";
}
$("check-start").addEventListener("click", () => {
  checker?.terminate();
  $("check-start").disabled = true;
  $("check-steps").hidden = false;
  $("check-wrong").hidden = $("check-limit").hidden = true;
  $("wrong-answer").textContent = "";
  $("check-status").textContent = "Checking. The list takes up to a minute.";
  for (const [name, { wait }] of Object.entries(STEPS)) setStep(name, "wait", wait);
  const results = [];
  checker = new Worker(new URL("./check.worker.mjs", import.meta.url), { type: "module" });
  checker.addEventListener("error", () => endCheck("This browser could not run the check. Try a current Chrome, Firefox or Safari."));
  checker.addEventListener("message", ({ data }) => {
    if (data.ready) return checker.postMessage({ job: "check" });
    if (data.error) return endCheck(`The check could not finish. ${data.error}`);
    if (data.percent) return setStep("list", "wait", `Hashing ${listed} wallets, ${data.percent}% done.`);
    if (data.step === "wrong") {
      $("wrong-answer").textContent = data.ok ? "The changed result was accepted, so this check can’t be trusted." : `Refused. ${number(data.no)} ADA for No doesn’t fit the locked votes. Only this page’s copy was changed.`;
      return;
    }
    results.push(data.ok);
    setStep(data.step, data.ok ? "good" : "bad", STEPS[data.step][data.ok ? "good" : "bad"]);
    if (data.step === "ballots") setStep("totals", "wait", "Locking them again…");
    if (data.step !== "list") return;
    const good = results.every(Boolean);
    $("check-status").textContent = good ? "All three checks passed." : "This count did not pass.";
    $("check-wrong").hidden = !good;
    $("check-limit").hidden = false;
    $("check-start").disabled = false;
    $("check-start").textContent = "Check again";
  });
});
$("wrong-start").addEventListener("click", () => checker?.postMessage({ job: "wrong" }));

// ---- Start ------------------------------------------------------------------------------------

$("question").textContent = QUESTION;
drawRosettes();
function listWallets() {
  const wallets = findWallets();
  $("wallets").replaceChildren(...wallets.map((wallet) => {
    const button = make("button", { type: "button", className: "wallet" }, ...(wallet.icon ? [make("img", { src: wallet.icon, alt: "" })] : []), `Use ${wallet.name}`);
    button.addEventListener("click", () => useWallet(wallet));
    return button;
  }));
}
listWallets();
// Wallets can add themselves a moment after the page loads.
setTimeout(listWallets, 800);
for (const button of document.querySelectorAll("[data-copy]")) button.addEventListener("click", async () => {
  try { await navigator.clipboard.writeText($(button.dataset.copy).textContent); $("copied").textContent = "Address copied"; button.textContent = "Copied"; setTimeout(() => { button.textContent = "Copy"; }, 1600); } catch { button.textContent = "Select and copy"; }
});
showNetwork();
import("./open-vote.mjs").then(({ start }) => start());
