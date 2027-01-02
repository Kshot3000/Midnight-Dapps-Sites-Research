// Real jobs on Midnight's Preview network. A client locks test money from this
// page, and whoever gets the link can do the work and be paid.
import { Buffer } from "buffer/";
import { openBook } from "./book.mjs";
import { PHASE, TEST_DOLLARS, amountCommitment, arbiterKey, clientKey, escrow, freelancerKey, inviteKey, startedWith, testDollars } from "./contracts.mjs";
import { dueTo, lockedCoin, offeredShare, readNote, sealNote, soundOffer } from "./job.mjs";
import { arbiterCode, invitation, publicKey, readArbiterCode, readLink } from "./links.mjs";
import { connectWallet, findWallets } from "./midnight-wallet.mjs";
import { explain } from "./reasons.mjs";
import { clock, fairTimes, reviewTime, stepsFor, timetable } from "./rules.mjs";

globalThis.Buffer ??= Buffer; // Midnight's runtime needs it as soon as a contract makes a coin, and browsers have none.

const $ = (id) => document.getElementById(id);
const NETWORK = "preview", book = openBook(), color = Uint8Array.from(TEST_DOLLARS.color.match(/../g) ?? [], (pair) => Number.parseInt(pair, 16));
const PROVING = {
  fund: "Making two proofs in your browser. It takes about half a minute.",
  take: "Making two proofs in your browser. It takes about half a minute.",
  collect: "Making the proofs that pay you, in your browser. It takes a minute or two, so leave this tab open.",
};
const STEPS = {
  proving: "Making the proof in your browser. It takes a few seconds.",
  sending: "Approve it in your wallet.",
  waiting: "Your wallet is still finishing its last transaction. Trying again in a minute.",
  submitting: "Sent. Waiting for the network to confirm it.",
  again: "Something changed while you were busy. Making your proof again. If you’ve already approved one, your wallet will ask once more.",
};
// The contract's own rules, in words for the person they stop.
const RULES = [
  [/already taken this job/, "Somebody has already taken this job, so nothing was sent."],
  [/do not match the open offer|no split offer/, "The offer has just changed, so nothing was sent. Look at it again."],
  [/deadline has passed|window has passed|time to decide has passed/, "The time for that has just run out, so nothing was sent."],
  [/Escrow is not|Escrow has n|can be disputed|can no longer be taken/, "The job has just moved on, so nothing was sent. Look at it again."],
];
const random = () => crypto.getRandomValues(new Uint8Array(32));
const money = (value) => Number(value).toLocaleString("en-US");
const now = () => Date.now() / 1000;
const say = (text, bad = false) => { $("job-status").textContent = text; if (bad) $("job-status").dataset.tone = "error"; else delete $("job-status").dataset.tone; };

let api, prover, chain, address, record, job = {}, role, purse, note, looked = 0, working = false, shown;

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
    controls.forEach((each) => { each.disabled = false; });
    render();
  }
}

/** The jobs somebody can be in with what this browser knows. */
function hats() {
  if (!record) return [];
  const arbiter = book.arbiter();
  return [
    job.client && clientKey(job.client) === record.clientDigest && "client",
    job.freelancer && freelancerKey(job.freelancer) === record.freelancerDigest && "freelancer",
    job.invite && !record.freelancerDigest && (!job.client || job.trying) && "invited",
    arbiter && arbiterKey(arbiter) === record.arbiterDigest && "arbiter",
  ].filter(Boolean);
}
const fits = () => Boolean(job.nonce) && amountCommitment(record.escrowId, job.amount, job.nonce) === record.amountDigest;

const RIGGED = "The deadlines or the offer in this job weren’t made by this page, and could cost you your pay. Don’t start work for it, and ask the client for a new link.";
const rigged = (state) => !fairTimes(state) || !soundOffer(job, state);

async function look() {
  const here = address, { ledger } = await chain.readContract(NETWORK, here);
  if (here !== address) return;
  record = ledger;
  job = book.of(here);
  const held = hats();
  if (role === "invited" && held.includes("freelancer")) role = "freelancer";
  if (!held.includes(role)) [role] = held;
  note = job.nonce && record.delivery.some(Boolean) ? await readNote(job, record.delivery) : undefined;
  looked = now();
}

async function send(circuit, secrets, { args = [], landed, thanks, ...rest }) {
  const { call } = await import("./send.mjs");
  await call({
    api, network: NETWORK, contract: escrow, address, circuit, args, prover, ...rest, landed: ({ ledger }) => landed(ledger),
    privateState: { clientSecret: job.client, freelancerSecret: job.freelancer, inviteSecret: job.invite, arbiterSecret: book.arbiter(), amountOpening: job.nonce && { amount: job.amount, nonce: job.nonce }, ...secrets },
    onStep: (step) => say((step === "proving" && PROVING[circuit]) || STEPS[step]),
  });
  await look();
  say(typeof thanks === "function" ? thanks() : thanks);
}

const myKeys = async () => { const keys = await api.getShieldedAddresses(); return { coinPublicKey: publicKey(keys.shieldedCoinPublicKey), encryptionPublicKey: publicKey(keys.shieldedEncryptionPublicKey) }; };
const inWallet = async () => BigInt((await api.getShieldedBalances())[TEST_DOLLARS.color] ?? 0);

const asFreelancer = () => role === "freelancer";
const ended = (phase) => phase === PHASE.RELEASED || phase === PHASE.REFUNDED || phase === PHASE.SPLIT;
const DO = {
  fund: { words: () => `Lock ${money(job.amount)} test dollars`, run: () => send("fund", {}, { landed: ({ phase }) => phase !== PHASE.OPEN, thanks: "The money is locked. Copy the link and send it to your freelancer." }) },
  join: { words: () => "Take the job", run: async () => {
    const before = await chain.readContract(NETWORK, address), { inspect, checkStart } = await import("./send.mjs");
    say("Checking the contract and the money in it…");
    await inspect(before, { contract: escrow, address, coin: lockedCoin(job, color), color, prover });
    await checkStart(await chain.readFirst(NETWORK, address), { contract: escrow, prover, args: startedWith });
    if (rigged(before.ledger)) throw new Error(RIGGED);
    book.note(address, { freelancer: job.freelancer ?? random() });
    job = book.of(address);
    const mine = freelancerKey(job.freelancer);
    await send("join", {}, { landed: ({ freelancerDigest }) => { if (freelancerDigest && freelancerDigest !== mine) throw new Error("Somebody has already taken this job"); return freelancerDigest === mine; }, thanks: "The job is yours. The money can’t leave without you now. Come back to this browser when the work is done." });
  } },
  callOff: { words: () => "Call it off and take the money back", run: () => send("endEarly", {}, { args: [false], landed: ({ phase }) => phase === PHASE.REFUNDED, thanks: "Called off. Now collect your money." }) },
  release: { words: () => "Pay the freelancer", run: () => send("endEarly", {}, { args: [false], landed: ({ phase }) => phase === PHASE.RELEASED, thanks: "Paid. The freelancer can collect the money now." }) },
  giveBack: { words: () => "Give the money back to the client", run: () => send("endEarly", {}, { args: [true], landed: ({ phase }) => phase === PHASE.REFUNDED, thanks: "The client can collect the money now." }) },
  settle: { words: () => "Settle it now", run: () => send("settleOverdue", {}, { landed: ({ phase }) => ended(phase), thanks: "Settled." }) },
  dispute: { words: () => "Call in the arbiter", run: () => send("openDispute", {}, { args: [asFreelancer()], landed: ({ phase }) => phase === PHASE.DISPUTED, thanks: "The arbiter can decide now. Send them this job’s link." }) },
  decide: { words: () => "Pay the freelancer", run: () => decide(true) },
  refund: { words: () => "Give it back to the client", run: () => decide(false) },
  withdrawSplit: { words: () => "Take my offer back", run: () => send("offerSplit", { splitShare: 0n }, { args: [asFreelancer()], landed: ({ splitFrom }) => splitFrom === 0n, thanks: "Your offer is gone." }) },
  acceptSplit: { words: () => "Accept this split", run: () => send("acceptSplit", { splitShare: seen }, { landed: ({ phase }) => phase === PHASE.SPLIT, thanks: "Agreed. Both of you can collect now." }) },
  collect: { words: () => `Collect ${money(dueTo(job, record, asFreelancer()))} test dollars`, run: async () => {
    const mine = dueTo(job, record, asFreelancer()), other = record.clientCollected || record.freelancerCollected, before = await inWallet().catch(() => undefined);
    await send("collect", {}, {
      args: [asFreelancer()], coin: lockedCoin(job, color, other ? mine : undefined), payee: await myKeys(),
      landed: ({ clientCollected, freelancerCollected }) => asFreelancer() ? freelancerCollected : clientCollected,
      thanks: `${money(mine)} test dollars are yours. They show up in your wallet within a minute, as a private token without a name.`,
    });
    for (let tries = 0; before !== undefined && tries < 10 && await inWallet().catch(() => before) === before; tries++) await new Promise((resolve) => setTimeout(resolve, 3000));
    purse = await inWallet().catch(() => purse);
  } },
};
const decide = (release) => send("resolveDispute", {}, { args: [release], landed: ({ phase }) => ended(phase), thanks: "Decided. That can’t be changed any more." });
let seen; // The offered share as it stood on the page when the person pressed the button.

const HEADS = {
  open: () => "The money isn’t in yet",
  funded: ({ taken }) => taken ? "The money is locked. Work has started" : "The money is locked",
  delivered: () => "The work is in",
  disputed: () => "The arbiter decides",
  released: () => record.freelancerCollected ? "Paid" : "The freelancer gets the money",
  refunded: () => record.clientCollected ? "Given back" : "The client gets the money back",
  split: () => record.freelancerCollected && record.clientCollected ? "Split and paid" : "You agreed a split",
};
const LEADS = {
  open: () => ({ client: "Put the money in to start. The freelancer sees that it’s there before they begin.", invited: "Don’t start yet. The client hasn’t locked the money." })[role] ?? "The client hasn’t locked the money.",
  funded: ({ taken }) => taken
    ? { client: "Neither of you can take it out alone. If no work comes in before the time runs out, it goes back to you.", freelancer: "Do the work, then say here that it’s done. If you don’t before the time runs out, the money goes back to the client." }[role] ?? "The freelancer is at work. The amount is known to the two sides only."
    : { client: "Send the freelancer the link. Until they take the job, you can call it off.", invited: `${money(job.amount)} test dollars are waiting for you in this contract. Take the job, and the client can’t take them back before the time runs out.` }[role] ?? "Nobody has taken this job yet. The amount is known to the two sides only.",
  delivered: () => ({ client: "Look at it and pay. If you say nothing before the time runs out, the freelancer gets paid.", freelancer: "The client is looking at it. If they say nothing before the time runs out, you get paid." })[role] ?? "The client is looking at the work.",
  disputed: () => `${role === "arbiter" ? "Ask both sides what happened, then decide. You can’t see the amount." : "Tell the arbiter your side and send them this job’s link."} Without a decision in time, ${record.disputedFrom === 2n ? "the freelancer gets paid, because the work is in" : "the money goes back to the client, because no work came in"}.`,
  released: () => asFreelancer() && !record.freelancerCollected ? "It’s yours. Collect it to any wallet you like." : "This job is over. What was paid stays between the two sides.",
  refunded: () => role === "client" && !record.clientCollected ? "It’s yours again. Collect it to any wallet you like." : "This job is over. The amount stays between the two sides.",
  split: () => "Each side collects its own part. Everybody else only sees that it was split.",
};
const STANDS = { open: "empty", funded: "locked", delivered: "locked", disputed: "disputed", released: "freelancer", refunded: "client", split: "split" };

const button = (words, run, className = "button") => { const item = Object.assign(document.createElement("button"), { type: "button", className, textContent: words }); item.addEventListener("click", run); return item; };
const press = (step) => () => { seen = job.nonce && record.splitFrom ? offeredShare(job, record) : undefined; busy("Looking at the job…", async () => { await look(); await DO[step].run(); }); };
const SERIOUS = ["join", "release", "fund", "acceptSplit", "settle", "collect", "decide"];

function render() {
  const view = Boolean(address), steps = view && record && stepsFor(record, role, now());
  $("job-start").hidden = view;
  $("job-view").hidden = !steps;
  $("job-form").hidden = !api;
  $("job-connect").hidden = Boolean(api) || Boolean(steps && !steps.steps.length);
  $("job-arbiter-help").hidden = view;
  if (purse !== undefined) $("job-purse").textContent = `You have ${money(purse)} test dollars.`;
  const mine = book.all().filter((each) => each.address !== address && (each.client || each.freelancer));
  $("job-mine").hidden = !mine.length;
  $("job-list").replaceChildren(...mine.slice(-6).reverse().map(({ address: where, title, client }) => {
    const item = document.createElement("li");
    item.append(Object.assign(document.createElement("a"), { href: `#job=${where}`, textContent: title }), ` ${client ? "you’re the client" : "you’re the freelancer"}`);
    return item;
  }));
  $("job-ring").dataset.state = steps ? STANDS[steps.name] : "idle";
  const known = steps && job.nonce;
  const typed = view ? 0 : Number($("job-pay").value), ready = typed >= 1 && typed <= 10_000;
  $("job-amount").textContent = known ? money(job.amount) : steps ? "•••" : ready ? money(Math.floor(typed)) : "";
  $("job-unit").textContent = known || ready ? "test dollars" : steps ? "hidden" : "";
  if (!steps) return;

  const held = hats(), { name } = steps;
  $("job-hats").hidden = held.length < 2;
  $("job-hats").replaceChildren(...held.map((hat) => { const item = button({ client: "Client", freelancer: "Freelancer", invited: "Freelancer", arbiter: "Arbiter" }[hat], () => { role = hat; say(""); render(); }, ""); item.setAttribute("aria-pressed", String(hat === role)); return item; }));
  $("job-name").textContent = job.title ?? "A job";
  $("job-phase").textContent = HEADS[name](steps);
  $("job-lead").textContent = steps.steps.includes("settle") ? "The time is up. Anyone can settle it now, and the contract decides who gets the money." : steps.waiting ? "The time is up. It can be settled in a moment." : LEADS[name](steps);

  $("job-note").hidden = !note || !["client", "freelancer"].includes(role);
  if (note) {
    const link = /^https:\/\/[^\s]+$/.test(note) && Object.assign(document.createElement("a"), { href: note, textContent: note, target: "_blank", rel: "noopener noreferrer" });
    $("job-note").replaceChildren(role === "client" ? "The freelancer wrote: " : "You wrote: ", link || note);
  }
  const offer = record.splitFrom && known && ["client", "freelancer"].includes(role) && !ended(record.phase) ? offeredShare(job, record) : undefined;
  $("job-offer").hidden = offer === undefined;
  if (offer !== undefined) $("job-offer").textContent = `${steps.steps.includes("withdrawSplit") ? "You offered to split it" : role === "client" ? "The freelancer offers to split it" : "The client offers to split it"}: ${money(offer)} to the freelancer, ${money(job.amount - offer)} back to the client. Nobody else can read this.`;

  const can = api ? steps.steps.flatMap((step) => step === "decide" ? ["decide", "refund"] : [step]) : [];
  const split = can.includes("offerSplit") && job.amount > 1n;
  $("job-deliver").hidden = !can.includes("deliver");
  $("job-split").hidden = !split;
  $("job-share").max = known ? String(job.amount - 1n) : "";
  const main = can.filter((step) => SERIOUS.includes(step)), less = can.filter((step) => DO[step] && !SERIOUS.includes(step) && step !== "refund");
  $("job-steps").replaceChildren(
    ...main.map((step, i) => button(DO[step].words(), press(step), i ? "button" : "button primary")),
    ...(can.includes("refund") ? [button(DO.refund.words(), press("refund"))] : []),
    ...(role === "client" && name === "funded" && !steps.taken && job.invite ? [button("Copy the freelancer’s link", share, "button primary")] : []),
    ...(name === "disputed" && role !== "arbiter" && role ? [button("Copy the arbiter’s link", () => copy(`${location.origin}${location.pathname}#job=${address}`, "Copied. This link doesn’t show the amount."))] : []),
  );
  $("job-less").replaceChildren(...less.map((step) => button(DO[step].words(), press(step))));
  $("job-more").hidden = !split && !less.length;
  $("job-fine").textContent = [
    !role && "You’re looking in from outside. This is all anybody else can see.",
    role === "invited" && `Once you hand in the work, the client has ${reviewTime(record)} to look at it. If they say nothing, you get paid.`,
    role === "invited" && record.arbiterDigest && `If you two disagree, the holder of this code decides: ${arbiterCode(record.arbiterDigest)}. Ask them that it’s really theirs.`,
    role === "invited" && !record.arbiterDigest && "There is no arbiter, so nobody can decide for you if you two disagree.",
    (role === "client" || role === "freelancer") && "Your key is only in this browser. Without it nobody can act or collect for you.",
  ].filter(Boolean).join(" ");
  $("job-address").textContent = address;
  shown = `${name} ${steps.steps.join()} ${steps.waiting}`;
  tick();
}

const mark = () => [record.phase, record.splitRound, record.splitFrom, record.freelancerDigest, record.clientCollected, record.freelancerCollected].join();

function tick() {
  if (!address || !record) return;
  const { until } = stepsFor(record, role, now());
  $("job-clock").textContent = until ? clock(until - now()) : "";
  $("job-clock").hidden = !until;
}

const copy = async (text, thanks) => { try { await navigator.clipboard.writeText(text); say(thanks); } catch { say(text); } };
const share = () => copy(invitation(`${location.origin}${location.pathname}`, address, job), "Link copied. It opens the job for one freelancer, so send it to nobody else.");

$("job-take").addEventListener("click", () => busy("Getting test dollars…", async () => {
  const { call } = await import("./send.mjs"), before = await inWallet();
  await call({
    api, network: NETWORK, contract: testDollars, address: TEST_DOLLARS.address, circuit: "take", privateState: { freshNonce: random() }, payee: await myKeys(), prover,
    landed: async () => { purse = await inWallet(); return purse > before; }, onStep: (step) => say((step === "proving" && PROVING.take) || STEPS[step]),
  });
  say("10,000 test dollars are in your wallet. It shows them as a private token without a name.");
}));

$("job-pay").addEventListener("input", render);
$("job-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const title = $("job-title").value.trim(), amount = BigInt($("job-pay").valueAsNumber), seconds = Number(document.querySelector('[name="job-time"]:checked').value), code = $("job-arbiter").value;
  busy("Setting up the contract…", async () => {
    const arbiter = code.trim() ? readArbiterCode(code) : 0n;
    purse = await inWallet();
    if (purse < amount) throw new Error(`You have ${money(purse)} test dollars, which is less than the pay. Get some more first.`);
    const { deploy } = await import("./send.mjs"), id = random(), made = { title, amount, nonce: random(), invite: random(), client: random() };
    let where;
    await deploy({
      api, network: NETWORK, contract: escrow, prover,
      args: [id, color, clientKey(made.client), inviteKey(made.invite), arbiter, amountCommitment(id, amount, made.nonce), ...timetable(seconds)],
      onAddress: (at) => { where = at; book.note(at, made); },
      onStep: (step) => say(STEPS[step]),
    }).catch((error) => { if (error.step !== "send") book.forget(where); throw error; });
    await chain.waitFor(NETWORK, where, () => true);
    address = where;
    history.pushState(null, "", `#job=${where}`);
    await look();
    event.target.reset();
    render();
    document.querySelectorAll("#job-view button").forEach((each) => { each.disabled = true; });
    await DO.fund.run();
  });
});

$("job-deliver").addEventListener("submit", (event) => {
  event.preventDefault();
  const words = $("job-words").value.trim();
  busy("Looking at the job…", async () => {
    await look();
    await send("claimDelivery", {}, { args: [await sealNote(job, words)], landed: ({ delivery }) => delivery.some(Boolean), thanks: "Done. The client can read your note now." });
    event.target.reset();
  });
});

$("job-split").addEventListener("submit", (event) => {
  event.preventDefault();
  const splitShare = BigInt($("job-share").valueAsNumber), me = asFreelancer();
  busy("Looking at the job…", async () => {
    await look();
    await send("offerSplit", { splitShare }, { args: [me], landed: (ledger) => ledger.splitFrom === (me ? 2n : 1n) && offeredShare(job, ledger) === splitShare, thanks: `Offered. The ${me ? "client" : "freelancer"} sees it on their page. Nobody else can read the numbers.` });
    event.target.reset();
  });
});

$("job-code").addEventListener("click", () => {
  try {
    const code = arbiterCode(arbiterKey(book.becomeArbiter(random())));
    $("job-code-text").textContent = code;
    copy(code, "Copied your arbiter’s code.");
  } catch (error) { console.warn(error); say("This browser won’t keep your key, so you can’t be an arbiter here. Private windows do that.", true); }
});

function listWallets() {
  const found = findWallets();
  $("job-none").hidden = found.length > 0;
  $("job-wallets").replaceChildren(...found.map((wallet) => button(`Connect ${wallet.name}`, () => busy(`Waiting for ${wallet.name}…`, async () => {
    api = await connectWallet(wallet);
    prover ??= (await import("./prover.mjs")).openProver();
    say("Connected.");
    try { purse = await inWallet(); } catch { purse = 0n; }
  }))));
}

async function visit() {
  const link = readLink(location.hash);
  if (link?.address === address && record && !link?.offer) return;
  address = link?.address;
  record = role = note = undefined;
  job = {};
  if (link?.offer || link?.broken) history.replaceState(null, "", `#job=${address}`); // The secrets don't belong in the address bar.
  render();
  if (!address) return say("");
  $("real").scrollIntoView({ behavior: "instant" });
  if (link.broken) return say("This link is damaged. Ask for a new one, and copy all of it.", true);
  say("Looking for the job…");
  try {
    // Somebody who opens their own link plays the freelancer too. That's fine for a try.
    if (link.offer) book.note(address, { title: link.offer.title, amount: link.offer.amount, nonce: link.offer.nonce, invite: link.offer.invite, trying: true });
    await look();
    if (link.offer && hats().includes("invited")) role = "invited";
    say("");
    if (job.nonce && !fits()) { record = undefined; say("The amount in this link isn’t the one in the contract. Don’t start work for it, and ask the client for a new link.", true); }
    else if (role === "invited" && rigged(record)) { record = undefined; say(RIGGED, true); }
  } catch (error) {
    console.warn(error);
    say(/no contract/.test(error?.message) ? "There is no job at this link on the test network. A new one can take a minute to show up." : "This job can’t be read right now. Try again later.", true);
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
    if (document.hidden || !address || !record || working) return;
    tick();
    const { name, steps, waiting } = stepsFor(record, role, now());
    if (`${name} ${steps.join()} ${waiting}` !== shown) render();
    if (now() - looked > 6 && !(ended(record.phase) && !steps.length)) {
      const before = mark();
      looked = now();
      look().then(() => { if (!working && before !== mark()) { say(""); render(); } }, () => {}); // What it said belongs to how things were.
    }
  }, 1000);
}
