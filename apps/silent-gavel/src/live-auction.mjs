// Real auctions on Midnight's Preview network. Anyone with a Midnight wallet can
// open one from this page, and whoever gets its link can bid.
import { openBook } from "./book.mjs";
import { NotGenuine, checkAuction } from "./genuine.mjs";
import { connectWallet, findWallets } from "./midnight-wallet.mjs";
import { explain } from "./reasons.mjs";
import { LIMIT, clock, phaseOf, seatsOf, timetable } from "./rules.mjs";
import { bidCommitment, handoffKey, randomScalar, readOpenings, reserveCommitment } from "./simulator.mjs";

const $ = (id) => document.getElementById(id);
const NETWORK = "preview", book = openBook();
const STEPS = {
  proving: "Making the proof in your browser. It takes about 20 seconds.",
  sending: "Approve the fee in your wallet. It never sees an amount.",
  waiting: "Your wallet is still finishing its last transaction. Trying again in a minute.",
  submitting: "Sent. Waiting for the network to confirm it.",
  again: "Somebody else got in first. Making your proof again. If you’ve already approved one, your wallet will ask once more.",
};
// The contract's own rules, in words for the person they stop.
const RULES = [
  [/Commit window is closed/, "Bidding has just closed, so nothing was sent."],
  [/reached its bid capacity/, "All eight places are taken, so nothing was sent."],
  [/Reveal window is closed/, "Bids can’t be opened right now, so nothing was sent."],
  [/already open/, "That bid is already open."],
  [/already finalized/, "This auction is already closed."],
];
const random = () => crypto.getRandomValues(new Uint8Array(32));
const number = (value) => Number(value).toLocaleString("en-US");
const now = () => Date.now() / 1000;
const say = (text, bad = false) => { $("live-status").textContent = text; $("live-status").toggleAttribute("data-error", bad); };

/** The public half of a circuit, as this page would put it on the network. */
async function verifierKey(circuit) {
  const response = await fetch(new URL(`./keys/${circuit}.verifier`, document.baseURI));
  if (!response.ok) throw new Error("The files for checking the contract could not be loaded.");
  return new Uint8Array(await response.arrayBuffer());
}

let api, prover, chain, address, auction, checked, looked = 0, working = false, shown;

async function busy(text, work) {
  if (working) return;
  working = true;
  const controls = [...document.querySelectorAll("#real button, #real input")];
  controls.forEach((each) => { each.disabled = true; });
  say(text);
  try { await work(); } catch (error) {
    console.warn(error);
    say(RULES.find(([rule]) => rule.test(error?.message))?.[1] ?? explain(error), true);
  } finally {
    working = false;
    shown = address && auction && phaseOf(auction, now()).name;
    controls.forEach((each) => { each.disabled = false; });
    render();
  }
}

const digestOf = ({ amount, nonce }) => bidCommitment(auction.auctionId, amount, nonce);
const seats = () => seatsOf(auction, book.of(address).bids.map(digestOf));

async function look() {
  const here = address, found = await chain.readContract(NETWORK, here), { ledger } = found;
  // Once is enough: what this looks for can't change afterwards.
  if (checked !== here) await checkAuction(found, verifierKey);
  if (here !== address) return;
  checked = here;
  auction = ledger;
  looked = now();
}

async function send(circuit, privateState, args, landed, thanks) {
  const { call } = await import("./send.mjs");
  await call({ api, network: NETWORK, address, circuit, args, privateState, landed, prover, onStep: (step) => say(STEPS[step]) });
  await look();
  say(thanks);
}

function envelope({ index, state, mine }, openings) {
  const item = document.createElement("li"), name = document.createElement("b"), note = document.createElement("span");
  item.dataset.state = state;
  if (mine >= 0) item.dataset.mine = "";
  name.textContent = `Bid ${index + 1}${mine >= 0 ? ", yours" : ""}`;
  const amount = mine >= 0 ? book.of(address).bids[mine].amount : openings[index]?.amount;
  const words = { empty: "Free", sealed: "Sealed", opened: "Opened", lost: "Not opened", won: `Won at ${number(auction.clearingPrice)}` }[state];
  note.textContent = state !== "won" && amount !== undefined ? `${words}, ${number(amount)}` : words;
  item.append(name, note);
  return item;
}

const LEADS = {
  bidding: () => "Everyone sees how many bids are in, and not one amount.",
  pause: ({ next }) => ({ opening: "Bidding is over. Opening starts in a moment.", closing: "Opening is over. The host can close the auction in a moment.", abandoned: "The host’s time is up." })[next],
  opening: () => "Bidders open their bids now, for the host’s eyes only. A bid that stays shut is out.",
  closing: () => "The host closes the auction now. The contract finds the best bid and publishes only that price.",
  abandoned: () => "The host never closed this auction. Anyone can end it, with no winner.",
  cancelled: () => "This auction was ended without a winner, because the host never closed it. No amount was published.",
  done: () => auction.hasWinner ? "The losing bids stay secret. The contract checked that the best opened bid won." : "No opened bid reached the host’s lowest price. None of the amounts were published.",
};
const HEADS = {
  bidding: () => "Bidding is open", pause: () => "One moment", opening: () => "Opening the bids", closing: () => "Waiting for the gavel",
  abandoned: () => "Left unfinished", cancelled: () => "Ended, no winner", done: () => auction.hasWinner ? `Sold for ${number(auction.clearingPrice)}` : "Not sold",
};

function render() {
  const hosting = !address;
  $("live-host").hidden = !hosting;
  $("live-auction").hidden = hosting || !auction;
  // Without an auction to show, there is nothing to connect a wallet for.
  $("live-connect").hidden = Boolean(api) || !hosting && !auction;
  $("live-open").hidden = !api;
  const mine = book.all().filter((each) => each.address !== address && each.lot);
  $("live-mine").hidden = !mine.length;
  $("live-list").replaceChildren(...mine.slice(-6).reverse().map(({ address: where, lot, host }) => {
    const item = document.createElement("li"), link = Object.assign(document.createElement("a"), { href: `#auction=${where}`, textContent: lot });
    item.append(link, ` ${host ? "you’re the host" : "you bid"}`);
    return item;
  }));
  if (hosting || !auction) return;

  const own = book.of(address), phase = phaseOf(auction, now()), places = seats();
  const openings = own.host ? readOpenings(auction, own.host.secret) : [];
  $("live-lot").textContent = auction.lot;
  $("live-phase").textContent = HEADS[phase.name]();
  $("live-lead").textContent = LEADS[phase.name](phase);
  $("live-seats").replaceChildren(...places.map((place) => envelope(place, openings)));
  $("live-address").textContent = address;
  $("live-proof").href = `https://midnight.kshot.tech/tools/upgrade-check/#contract=${address}`;
  $("live-role").textContent = own.host ? `You’re the host. Your lowest price is ${number(own.host.reserve.amount)}, and only this browser knows it.` : "";
  const waiting = places.filter(({ state, mine }) => state === "sealed" && mine >= 0);
  const show = { bid: phase.name === "bidding" && places.some(({ state }) => state === "empty"), reveal: phase.name === "opening" && waiting.length, close: phase.name === "closing" && own.host, cancel: phase.name === "abandoned" };
  $("live-bid").hidden = !api || !show.bid;
  $("live-reveal").hidden = !api || !show.reveal;
  $("live-reveal").textContent = waiting.length > 1 ? `Open my bid of ${number(own.bids[waiting[0].mine].amount)}` : "Open my bid";
  $("live-close").hidden = !api || !show.close;
  $("live-cancel").hidden = !api || !show.cancel;
  $("live-connect").hidden = Boolean(api) || !Object.values(show).some(Boolean);
  $("live-share").hidden = phase.name !== "bidding";
  tick();
}

function tick() {
  if (!address || !auction) return;
  const { until } = phaseOf(auction, now());
  $("live-clock").textContent = until ? clock(until - now()) : "";
  $("live-clock").hidden = !until;
}

$("live-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const lot = $("live-name").value.trim(), amount = BigInt($("live-reserve").valueAsNumber), minutes = Number(document.querySelector('[name="live-minutes"]:checked').value);
  busy("Setting up the auction…", async () => {
    const { deploy } = await import("./send.mjs");
    const auctionId = random(), secret = randomScalar(), reserve = { amount, nonce: random() };
    let made;
    await deploy({
      api, network: NETWORK, prover,
      args: [lot, auctionId, ...timetable(minutes), handoffKey(secret), BigInt(LIMIT), reserveCommitment(auctionId, amount, reserve.nonce)],
      onAddress: (where) => { made = where; book.host(where, { lot, secret, reserve }); },
      onStep: (step) => say(STEPS[step]),
    }).catch((error) => { if (error.step !== "send") book.forget(made); throw error; });
    await chain.waitFor(NETWORK, made, () => true);
    address = made;
    history.pushState(null, "", `#auction=${made}`);
    await look();
    say("Your auction is open. Copy its link and send it to your bidders.");
    event.target.reset();
  });
});

$("live-bid").addEventListener("submit", (event) => {
  event.preventDefault();
  const bid = { amount: BigInt($("live-amount").valueAsNumber), nonce: random(), scalar: randomScalar() };
  busy("Looking at the auction…", async () => {
    await look();
    const digest = digestOf(bid);
    book.bid(address, auction.lot, bid);
    await send("commitBid", { bid }, [], (ledger) => ledger.acceptedDigests.member(digest), "Your bid is in and sealed. Come back to this browser when opening starts, or it won’t count.");
    event.target.reset();
  });
});

$("live-reveal").addEventListener("click", () => busy("Looking at the auction…", async () => {
  await look();
  const place = seats().find(({ state, mine }) => state === "sealed" && mine >= 0);
  if (!place) return say("Your bids are already open.");
  const bid = book.of(address).bids[place.mine], slot = BigInt(place.index);
  await send("revealBid", { bid, scalar: bid.scalar }, [slot], (ledger) => ledger.opened.member(slot), "Your bid is open. Only the host can read its amount.");
}));

$("live-close").addEventListener("click", () => busy("Looking at the auction…", async () => {
  await look();
  const { secret, reserve } = book.of(address).host, read = readOpenings(auction, secret);
  const openings = Array.from({ length: 8 }, (_, slot) => read[slot] ?? { amount: 0n, nonce: 0n });
  await send("finalize", { reserve, openings }, [], (ledger) => ledger.finalized, "The gavel is down. Everyone can see the result.");
}));

$("live-cancel").addEventListener("click", () => busy("Looking at the auction…", () => send("cancelUnfinalized", {}, [], (ledger) => ledger.cancelled, "The auction is over, with no winner.")));

$("live-share").addEventListener("click", async () => {
  const link = `${location.origin}${location.pathname}#auction=${address}`;
  try { await navigator.clipboard.writeText(link); say("Link copied. Anyone who has it can watch and bid."); } catch { say(link); }
});

function listWallets() {
  const found = findWallets();
  $("live-none").hidden = found.length > 0;
  $("live-wallets").replaceChildren(...found.map((wallet) => {
    const button = Object.assign(document.createElement("button"), { type: "button", className: "button", textContent: `Connect ${wallet.name}` });
    button.addEventListener("click", () => busy(`Waiting for ${wallet.name}…`, async () => {
      api = await connectWallet(wallet);
      say("Connected.");
      prover ??= (await import("./prover.mjs")).openProver();
      // Fetched now, so that the first bid starts sooner.
      if (address) prover.lookupKey("commitBid").catch(() => {});
    }));
    return button;
  }));
}

async function visit() {
  const [, wanted] = /^#auction=([0-9a-f]{64})$/.exec(location.hash) ?? [];
  if (wanted === address && auction) return;
  address = wanted;
  auction = shown = undefined;
  render();
  if (!wanted) return say("");
  $("real").scrollIntoView({ behavior: "instant" });
  say("Looking for the auction…");
  try { await look(); say(""); } catch (error) {
    if (wanted !== address) return; // They've gone on to another auction.
    console.warn(error);
    if (error instanceof NotGenuine) say("Don’t bid here. This isn’t the contract this page makes, so its host may have changed the rules, or could still do it. Ask for a new link.", true);
    else say(/no contract/.test(error?.message) ? "There is no auction at this link on the test network. A new one can take a minute to show up." : "This auction can’t be read right now. Try again later.", true);
  }
  render();
}

export async function start() {
  chain = await import("./chain.mjs");
  listWallets();
  // Wallets can add themselves a moment after the page loads.
  setTimeout(() => { if (!api) listWallets(); }, 1000);
  addEventListener("hashchange", () => { if (!working) visit(); });
  await visit();
  setInterval(() => {
    if (document.hidden || !address || !auction) return;
    tick();
    const { name } = phaseOf(auction, now());
    if (!working && name !== shown) {
      if (shown) say(""); // What it said belongs to the last phase.
      shown = name;
      render();
    }
    if (!working && now() - looked > 6 && !["done", "cancelled"].includes(name)) { looked = now(); look().then(render, () => {}); }
  }, 1000);
}
