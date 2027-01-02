// The vote that is open on Midnight's Preview network. Anyone with a Midnight
// wallet can send a real ballot. The visitor borrows the ticket of a practice
// wallet that has already signed in, because signing in needs a strong computer.
import vote from "../data/standing-vote.json";
import { bars, make, number } from "./parts.mjs";
import { connectWallet, findWallets } from "./midnight-wallet.mjs";
import { explain } from "./reasons.mjs";

const $ = (id) => document.getElementById(id);
const KEEP = `veilvote:${vote.address}`;
const ends = new Date(vote.ends);
const day = new Intl.DateTimeFormat("en-US", { month: "long", day: "numeric" }).format(ends).replace(" ", "\u00a0");
const isOver = () => Date.now() >= ends.getTime();
const label = (marker) => marker.toString(16).padStart(64, "0").slice(0, 8);
const STEPS = {
  proving: "Making the proof in your browser. It can take a minute.",
  sending: "Approve the fee in your wallet. It never sees how you voted.",
  waiting: "Your wallet is still finishing its last transaction. Trying again in a minute.",
  submitting: "Sent. Waiting for the network to confirm it.",
  again: "Somebody else got in first. Making your proof again.",
};

const say = (text, bad = false) => { $("real-status").textContent = text; $("real-status").classList.toggle("bad", bad); };
const show = (stage) => { for (const name of ["connect", "booth", "done", "over"]) $(`real-${name}`).hidden = name !== stage; };
// Only the ballot's public marker is kept, never the choice.
const mine = () => { try { return JSON.parse(localStorage.getItem(KEEP) ?? "[]").map(BigInt); } catch { return []; } };
const keep = (marker) => { try { localStorage.setItem(KEEP, JSON.stringify([...mine(), marker].map(String))); } catch { /* Private windows may refuse. */ } };

let api, prover, latest, working = false;

function showState(state) {
  latest = state;
  const ballots = [...state.ballots].map(([marker]) => marker), own = mine().filter((marker) => ballots.includes(marker));
  $("real-ballots").textContent = number(ballots.length);
  $("real-signed").textContent = `${ballots.length === 1 ? "locked ballot" : "locked ballots"}${isOver() ? "" : " so far"}, from ${number(state.signedIn.size())} ${state.signedIn.size() === 1n ? "ticket" : "tickets"}`;
  const others = ballots.filter((marker) => !own.includes(marker));
  $("real-list").replaceChildren(...[...own, ...others].slice(0, 8).map((marker) => make("li", {},
    make("span", { textContent: `Ballot ${label(marker)}${own.includes(marker) ? " (yours)" : ""}` }),
    make("span", {}, make("span", { className: "redacted", textContent: "abstain", ariaHidden: "true" }), make("span", { className: "visually-hidden", textContent: "locked" })))));
  $("real-more").textContent = ballots.length > 8 ? `and ${number(ballots.length - 8)} more` : "";
  if (working) return;
  if (isOver()) {
    $("real-head").textContent = "Closed";
    $("real-lead").textContent = `This ballot was open on Midnight’s Preview test network until ${day}. Anyone could send a vote to it from this page.`;
    $("real-over-note").textContent = state.result.is_some ? "Voting has closed and the locked votes have been counted." : "Voting has closed. The count is next: two of the three keepers have to open the totals.";
    $("real-bars").replaceChildren(...state.result.is_some ? [bars(state.result.value)] : []);
    return show("over");
  }
  $("real-head").textContent = `Open until ${day}`;
  if (own.length) { $("real-mine").textContent = label(own.at(-1)); show("done"); } else show(api ? "booth" : "connect");
}

async function refresh() {
  const { readLedger } = await import("./chain.mjs");
  showState(await readLedger(vote.address));
}

function listWallets() {
  const found = findWallets();
  $("real-none").hidden = found.length > 0;
  $("real-wallets").replaceChildren(...found.map((wallet) => {
    const button = make("button", { type: "button", className: "primary", textContent: `Connect ${wallet.name}` });
    button.addEventListener("click", () => busy(`Waiting for ${wallet.name}…`, async () => {
      api = await connectWallet(wallet);
      show("booth");
      say("Connected. Mark your ballot.");
      // Fetched now, so that the vote itself starts sooner.
      prover ??= (await import("./prover.mjs")).openProver();
      prover.lookupKey("vote").catch(() => {});
    }));
    return button;
  }));
}

async function busy(text, work) {
  if (working) return;
  working = true;
  const buttons = document.querySelectorAll("#real button, #real input");
  buttons.forEach((each) => { each.disabled = true; });
  say(text);
  try { await work(); } catch (error) { console.warn(error); say(explain(error), true); } finally { working = false; buttons.forEach((each) => { each.disabled = false; }); }
}

$("real-booth").addEventListener("submit", (event) => {
  event.preventDefault();
  const choice = new FormData(event.currentTarget).get("real-choice");
  if (!choice) return say("Mark one box first.", true);
  busy("Finding you a ticket…", async () => {
    const [{ call }, { readLedger }, { CHOICES, bigContract: contract }, { freeTickets }, { randomLocks }] = await Promise.all([import("./send.mjs"), import("./chain.mjs"), import("./contract.mjs"), import("./tickets.mjs"), import("./tally.mjs")]);
    const free = freeTickets(vote, await readLedger(vote.address));
    if (!free.length) throw new Error("Every ticket has been used for now. We add more, so please look again later.");
    const { secret, ada, marker } = free[crypto.getRandomValues(new Uint32Array(1))[0] % free.length];
    $("real-head").textContent = `Borrowed ticket, ${number(ada)} ADA`;
    say("Loading the proving files, 9 MB.");
    let state;
    await call({
      api, network: vote.network, contract, address: vote.address, circuit: "vote", prover,
      privateState: { ticket: { secret, ada }, choice: CHOICES.indexOf(choice), locks: randomLocks() },
      landed: ({ ledger }) => { state = ledger; return ledger.ballots.member(marker); },
      onStep: (step) => { if (step === "submitting") keep(marker); say(STEPS[step]); },
    });
    $("real-booth").reset();
    working = false;
    say("");
    showState(state);
    $("real-done").focus();
  });
});
$("real-again").addEventListener("click", () => { show(api ? "booth" : "connect"); say(""); });

export async function start() {
  $("real-question").textContent = vote.question.replace(/^Practice vote: ./, (start) => start.at(-1).toUpperCase());
  $("real-until").textContent = day;
  for (const each of document.querySelectorAll("[data-real-end]")) each.textContent = day;
  listWallets();
  // Wallets can add themselves a moment after the page loads.
  setTimeout(() => { if (!api) listWallets(); }, 1000);
  try { await refresh(); say(""); } catch (error) { console.warn(error); $("real-head").textContent = "Offline"; say("The test network can’t be reached right now. Try again later.", true); }
  setInterval(() => { if (!document.hidden && !working) refresh().catch(() => {}); }, 20_000);
}
