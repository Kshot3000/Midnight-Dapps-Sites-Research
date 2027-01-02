// Real auctions on Midnight's Preview network. Anyone with a Midnight wallet can
// open one from this page, and whoever gets its link can bid. Every bid locks its
// own amount in test dollars, so the winner really pays.
import { Buffer } from "buffer/";
import { allPlaces, digestOf, lockedCoin, readBids, sealed } from "./bids.mjs";
import { openBook } from "./book.mjs";
import { OUTCOME, TEST_DOLLARS, fundedAuction, publicHostKey, reserveCommitment, startedWith, testDollars } from "./contracts.mjs";
import { NotGenuine, Older, checkAuction, isOlder } from "./genuine.mjs";
import { publicKey } from "./keys.mjs";
import { connectWallet, findWallets } from "./midnight-wallet.mjs";
import { explain } from "./reasons.mjs";
import { clock, dueTo, phaseOf, seatsOf, timetable } from "./rules.mjs";
import { randomScalar } from "./simulator.mjs";

globalThis.Buffer ??= Buffer; // Midnight's runtime needs it as soon as a contract makes a coin, and browsers have none.

const $ = (id) => document.getElementById(id);
const NETWORK = "preview", book = openBook();
const color = Uint8Array.from(TEST_DOLLARS.color.match(/../g), (pair) => Number.parseInt(pair, 16));
const PROVING = {
  placeBid: "Making two proofs in your browser. It takes about half a minute.",
  take: "Making two proofs in your browser. It takes about half a minute.",
  collect: "Making the proofs that pay you, in your browser. It takes a minute or two, so leave this tab open.",
};
const STEPS = {
  proving: "Making the proof in your browser. It takes a few seconds.",
  sending: "Approve it in your wallet.",
  waiting: "Your wallet is still finishing its last transaction. Trying again in a minute.",
  submitting: "Sent. Waiting for the network to confirm it.",
  again: "Somebody else got in first. Making your proof again. If you’ve already approved one, your wallet will ask once more.",
};
// The contract's own rules, in words for the person they stop.
const RULES = [
  [/Bidding is closed/, "Bidding has just closed, so nothing was sent."],
  [/eight places are taken/, "All eight places are taken, so nothing was sent."],
  [/can't be opened now/, "Bids can’t be opened right now, so nothing was sent."],
  [/already open/, "That bid is already open."],
  [/already over/, "This auction is already over."],
  [/already been collected/, "This money has already been collected."],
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

let api, prover, chain, address, auction, checked, purse, looked = 0, working = false, shown;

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

const seats = () => seatsOf(auction, book.of(address).bids.map((bid) => digestOf(auction.auctionId, bid)));
const due = () => dueTo(auction, seats(), Boolean(book.of(address).host));

async function check(here) {
  for (let again = true; ; again = false) {
    const found = await chain.readContract(NETWORK, here);
    if (isOlder(found.state)) throw new Older();
    const coins = found.ledger.bidCount ? (await import("./send.mjs")).lockedCoins(found.block, here) : 0;
    try { await checkAuction(found, { verifierKey, coins }); } catch (error) {
      // A bid may have landed between the two halves of the answer.
      if (!(error instanceof NotGenuine) || !again) throw error;
      await new Promise((resolve) => setTimeout(resolve, 3000));
      continue;
    }
    await (await import("./send.mjs")).checkStart(await chain.readFirst(NETWORK, here), { contract: fundedAuction, prover: { verifierKey }, args: startedWith });
    return found;
  }
}

async function look() {
  // Checking once is enough: what it looks for can't change afterwards.
  const here = address, { ledger } = checked === here ? await chain.readContract(NETWORK, here) : await check(here);
  if (here !== address) return;
  checked = here;
  auction = ledger;
  looked = now();
}

async function send(circuit, privateState, { args = [], landed, thanks, ...rest }) {
  const { call } = await import("./send.mjs");
  await call({
    api, network: NETWORK, contract: fundedAuction, address, circuit, args, privateState, prover, ...rest,
    landed: ({ ledger }) => landed(ledger), onStep: (step) => say((step === "proving" && PROVING[circuit]) || STEPS[step]),
  });
  await look();
  say(thanks);
}

const myKeys = async () => { const keys = await api.getShieldedAddresses(); return { coinPublicKey: publicKey(keys.shieldedCoinPublicKey), encryptionPublicKey: publicKey(keys.shieldedEncryptionPublicKey) }; };
const inWallet = async () => BigInt((await api.getShieldedBalances())[TEST_DOLLARS.color] ?? 0);
/** Keeps asking until the wallet has noticed that money came or went. */
async function recount(before) {
  for (let tries = 0; tries < 15; tries++) {
    purse = await inWallet().catch(() => purse);
    if (purse !== before) return working || render();
    await new Promise((resolve) => setTimeout(resolve, 3000));
  }
}

function envelope({ index, state, mine, paid }, openings) {
  const item = document.createElement("li"), name = document.createElement("b"), note = document.createElement("span");
  item.dataset.state = state;
  if (mine >= 0) item.dataset.mine = "";
  name.textContent = `Bid ${index + 1}${mine >= 0 ? ", yours" : ""}`;
  const amount = mine >= 0 ? book.of(address).bids[mine].amount : openings.get(index)?.amount;
  const words = paid ? (state === "won" ? "Paid to the host" : "Money back") : { empty: "Free", sealed: "Sealed", opened: "Opened", lost: "Not opened", won: "Won" }[state];
  note.textContent = state === "won" ? `${words}, ${number(auction.clearingPrice)}` : amount !== undefined ? `${words}, ${number(amount)}` : words;
  item.append(name, note);
  return item;
}

const LEADS = {
  bidding: () => auction.bidCount ? "Every bid has its full amount locked behind it. Everyone sees how many are in, and not one amount." : "Every bid locks its full amount in the contract. Everyone sees how many are in, and not one amount.",
  pause: ({ next }) => ({ opening: "Bidding is over. Opening starts in a moment.", closing: "Opening is over. The host can close the auction in a moment.", abandoned: "The host’s time is up." })[next],
  opening: () => "Bidders open their bids now, for the host’s eyes only. A bid that stays shut is out.",
  closing: () => "The host closes the auction now. The contract finds the best bid and publishes only that price.",
  abandoned: () => "The host never closed this auction. Anyone can end it, with no winner.",
  cancelled: () => "The host never closed this auction, so every bidder gets their money back. No amount was published.",
  done: () => sold() ? `The contract checked that the best opened bid won. ${auction.collected.member(auction.winningSlot) ? "The host has the money" : "Its money goes to the host"}, everyone else gets theirs back, and the losing amounts stay secret.` : "No opened bid reached the host’s lowest price. Every bidder gets their money back, and no amount was published.",
};
const sold = () => auction.outcome === OUTCOME.SOLD;
const HEADS = {
  bidding: () => "Bidding is open", pause: () => "One moment", opening: () => "Opening the bids", closing: () => "Waiting for the gavel",
  abandoned: () => "Left unfinished", cancelled: () => "Ended, no winner", done: () => sold() ? `Sold for ${number(auction.clearingPrice)}` : "Not sold",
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
  const openings = own.host ? readBids(auction, own.host.secret) : new Map(), mineNow = due();
  $("live-lot").textContent = auction.lot;
  $("live-phase").textContent = HEADS[phase.name]();
  $("live-lead").textContent = LEADS[phase.name](phase);
  $("live-seats").replaceChildren(...places.map((place) => envelope(place, openings)));
  $("live-address").textContent = address;
  $("live-proof").href = `https://midnight.kshot.tech/tools/upgrade-check/#contract=${address}`;
  $("live-role").textContent = own.host ? `You’re the host. Your lowest price is ${number(own.host.reserve.amount)}, and only this browser knows it.` : own.bids.length ? "Only this browser can open your bid or take its money back, so come back to this one." : "";
  const waiting = places.filter(({ state, mine }) => state === "sealed" && mine >= 0);
  const show = { bid: phase.name === "bidding" && places.some(({ state }) => state === "empty"), reveal: phase.name === "opening" && waiting.length, close: phase.name === "closing" && own.host, cancel: phase.name === "abandoned", collect: mineNow.length };
  $("live-bid").hidden = !api || !show.bid;
  $("live-purse").textContent = purse === undefined ? "" : `You have ${number(purse)} test dollars.`;
  $("live-collect").hidden = !api || !show.collect;
  if (mineNow.length) $("live-collect").textContent = mineNow[0].state === "won" ? `Collect ${number(auction.clearingPrice)} test dollars` : `Take back ${number(own.bids[mineNow[0].mine].amount)} test dollars`;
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
    const auctionId = random(), secret = randomScalar(), reserve = { amount, seal: randomScalar() };
    let made;
    await deploy({
      api, network: NETWORK, contract: fundedAuction, prover,
      args: [lot, auctionId, color, ...timetable(minutes), publicHostKey(secret), reserveCommitment(auctionId, reserve)],
      onAddress: (where) => { made = where; book.host(where, { lot, secret, reserve }); },
      onStep: (step) => say(STEPS[step]),
    }).catch((error) => { if (error.step !== "send") book.forget(made); throw error; });
    await chain.waitFor(NETWORK, made, () => true);
    address = made;
    history.pushState(null, "", `#auction=${made}`);
    await look();
    purse = await inWallet().catch(() => purse);
    say("Your auction is open. Copy its link and send it to your bidders.");
    event.target.reset();
  });
});

$("live-take").addEventListener("click", () => busy("Getting test dollars…", async () => {
  const { call } = await import("./send.mjs"), before = await inWallet();
  await call({
    api, network: NETWORK, contract: testDollars, address: TEST_DOLLARS.address, circuit: "take", privateState: { freshNonce: random() }, payee: await myKeys(), prover,
    landed: async () => { purse = await inWallet(); return purse > before; }, onStep: (step) => say((step === "proving" && PROVING.take) || STEPS[step]),
  });
  say("10,000 test dollars are in your wallet. It shows them as a private token without a name.");
}));

$("live-bid").addEventListener("submit", (event) => {
  event.preventDefault();
  const bid = { amount: BigInt($("live-amount").valueAsNumber), secret: random(), scalar: randomScalar() };
  busy("Looking at the auction…", async () => {
    purse = await inWallet();
    if (purse < bid.amount) throw new Error(`You have ${number(purse)} test dollars, and a bid locks its full amount. Get some more first, or bid less.`);
    await look();
    const digest = digestOf(auction.auctionId, bid);
    book.bid(address, auction.lot, bid);
    await send("placeBid", { theBid: sealed(bid) }, {
      landed: ({ bids }) => [...bids].some(([, each]) => each === digest),
      thanks: `Your bid is in, with ${number(bid.amount)} test dollars locked behind it. Come back to this browser when opening starts, or it won’t count.`,
    });
    event.target.reset();
    recount(purse);
  });
});

$("live-reveal").addEventListener("click", () => busy("Looking at the auction…", async () => {
  await look();
  const place = seats().find(({ state, mine }) => state === "sealed" && mine >= 0);
  if (!place) return say("Your bids are already open.");
  const bid = book.of(address).bids[place.mine], slot = BigInt(place.index);
  await send("openBid", { theBid: sealed(bid), handoffScalar: bid.scalar }, { args: [slot], landed: ({ handoffs }) => handoffs.member(slot), thanks: "Your bid is open. Only the host can read its amount." });
}));

$("live-close").addEventListener("click", () => busy("Looking at the auction…", async () => {
  await look();
  const { secret, reserve } = book.of(address).host;
  await send("close", { reserve, openedBids: allPlaces(readBids(auction, secret)) }, { landed: ({ outcome }) => outcome !== OUTCOME.RUNNING, thanks: "The gavel is down. Everyone can see the result." });
}));

$("live-cancel").addEventListener("click", () => busy("Looking at the auction…", () => send("abandon", {}, { landed: ({ outcome }) => outcome !== OUTCOME.RUNNING, thanks: "The auction is over, and every bidder can take their money back." })));

$("live-collect").addEventListener("click", () => busy("Looking at the auction…", async () => {
  await look();
  const [place] = due();
  if (!place) return say("Everything of yours here has been collected.");
  const { host, bids } = book.of(address), asHost = place.state === "won", slot = BigInt(place.index);
  const bid = asHost ? readBids(auction, host.secret).get(place.index) : sealed(bids[place.mine]), before = await inWallet().catch(() => undefined);
  await send("collect", { theBid: bid, hostSecret: host?.secret ?? 1n, bidSecret: asHost ? random() : bids[place.mine].secret }, {
    args: [slot, asHost], coin: lockedCoin(bid, color), payee: await myKeys(), landed: ({ collected }) => collected.member(slot),
    thanks: `${number(bid.amount)} test dollars are ${asHost ? "yours" : "yours again"}. They show up in your wallet within a minute, as a private token without a name.`,
  });
  recount(before);
}));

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
      if (address) prover.lookupKey("placeBid").catch(() => {});
      purse = await inWallet().catch(() => undefined);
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
    if (error instanceof Older) say("This auction is from before bids were real money here, so this page can’t show it any more. Hold a new one instead.", true);
    else if (error instanceof NotGenuine) say("Don’t bid here. This isn’t the contract this page makes, so its host may have changed the rules, or could keep your money. Ask for a new link.", true);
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
    if (!working && now() - looked > 6 && !(auction.outcome !== OUTCOME.RUNNING && auction.collected.size() === auction.bidCount)) { looked = now(); look().then(render, () => {}); }
  }, 1000);
}
