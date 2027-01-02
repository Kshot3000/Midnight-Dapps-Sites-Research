// A secret ballot that somebody starts, on Midnight's Preview network. Everybody does
// their part from their own browser: signing in, keeping a key, voting, opening the totals.
import { openBook } from "../src/book.mjs";
import { stakeAddress } from "../src/cardano.mjs";
import { CHOICES } from "../src/choices.mjs";
import { drawRosettes } from "../src/guilloche.mjs";
import { ballotLink, readLink } from "../src/links.mjs";
import { LISTS, openList, weightOf } from "../src/lists.mjs";
import { connectWallet, findWallets as findMidnightWallets } from "../src/midnight-wallet.mjs";
import { FEWEST, addVotes, checkTerms, hasVoted, keeperSlot, placeOf, readBallot, termsId, tidy } from "../src/open-ballot.mjs";
import { ballotMarker, invitationHash, openContract, readOpenLedger, startedWith, ticketFor } from "../src/open-contract.mjs";
import { bars, make, number } from "../src/parts.mjs";
import { SAID_NO_CODES, explain } from "../src/reasons.mjs";
import { publicKeyOf, randomLocks, randomScalar } from "../src/tally.mjs";
import { connect as connectCardano, findWallets as findCardanoWallets } from "../src/wallet.mjs";

const $ = (id) => document.getElementById(id);
const NETWORK = "preview", book = openBook();
const STEPS = {
  proving: "Making the proof in your browser. It can take half a minute.",
  sending: "Approve it in your Midnight wallet. It never sees how you voted.",
  waiting: "Your wallet is still finishing its last transaction. Trying again in a minute.",
  submitting: "Sent. Waiting for the network to confirm it.",
  again: "Somebody else got in first. Making your proof again. If you’ve already approved one, your wallet will ask once more.",
};
// A block can show up here a little late. Everybody has to work with the same roll and
// the same votes, so the page moves on a bit after the contract does.
const LATE = 20;
const MADE_UP = "a made-up wallet";
const KEEPERS = ["First", "Second", "Third"];
const now = () => Math.floor(Date.now() / 1000);
const random = (length = 32) => crypto.getRandomValues(new Uint8Array(length));
const newTicket = () => random(31).reduce((all, byte) => all * 256n + BigInt(byte), 0n);
const moment = (seconds) => new Date(seconds * 1000).toLocaleString("en-US", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
const short = (address) => `${address.slice(0, address.indexOf("1") + 7)}…${address.slice(-5)}`;
const page = () => `${location.origin}${location.pathname}`;
const say = (text, bad = false) => { $("status").textContent = text; $("status").classList.toggle("bad", bad); };
const button = (words, run, className = "primary") => { const item = make("button", { type: "button", className, textContent: words }); item.addEventListener("click", run); return item; };

let api, prover, network, working = false, looked = 0;
let here;              // the ballot on the page: { address, terms, view, invited }
let starting = false;  // filling in the form although there is a ballot
const genuine = new Set(), lists = new Map();

const proving = async () => (prover ??= (await import("../src/prover.mjs")).openProver({ from: new URL("../keys/open/", document.baseURI).href }));
const listOf = ({ list }) => {
  if (!lists.has(list)) lists.set(list, openList(LISTS[list].fingerprint, async (file) => {
    const response = await fetch(new URL(`../lists/${list}/${file}`, document.baseURI));
    if (!response.ok) throw new Error("The list of wallets could not be loaded. Check your connection and try again.");
    return new Uint8Array(await response.arrayBuffer());
  }));
  return lists.get(list);
};
const readRecord = async (address) => (network ??= await import("../src/chain.mjs")).readContract(NETWORK, address, { parse: readOpenLedger });

async function read({ address, terms, invited }) {
  const record = await readRecord(address);
  // Throws unless this is a ballot with this page's rules, which nobody can change.
  if (!genuine.has(address)) {
    const [{ inspect, checkStart }, first] = await Promise.all([import("../src/send.mjs"), network.readFirst(NETWORK, address, { parse: readOpenLedger })]), ours = { contract: openContract, prover: await proving() };
    await inspect(record, ours);
    await checkStart(first, { ...ours, args: startedWith });
  }
  genuine.add(address);
  const time = Math.min(now(), Math.floor(record.block.timestamp / 1000)) - LATE;
  const view = await readBallot(record.ledger, { address, terms, find: (hash) => listOf(terms).find(hash), now: time });
  return { address, terms, invited, view };
}
async function look(at = here) {
  here = await read(at);
  looked = now();
  return here.view;
}

async function busy(text, work) {
  if (working) return;
  working = true;
  const controls = () => document.querySelectorAll("#room button, #room input, #room select, #room textarea");
  for (const each of controls()) each.disabled = true;
  say(text);
  try { await work(); } catch (error) {
    console.warn(error);
    say(explain(error), true);
  } finally {
    working = false;
    for (const each of controls()) each.disabled = false;
    render();
  }
}
/** unsent hears about a failure after which the transaction can't be on its way. */
async function send(options, unsent = () => {}) {
  const { call } = await import("../src/send.mjs");
  let sent = false;
  try {
    await call({ api, network: NETWORK, contract: openContract, address: here.address, read: readRecord, prover: await proving(), ...options, onStep: (step) => { sent ||= step === "submitting"; say(STEPS[step]); } });
  } catch (error) { if (!sent || SAID_NO_CODES.includes(error.code)) unsent(); throw error; }
}

// ---- What people do -------------------------------------------------------------------------

$("start").addEventListener("submit", (event) => {
  event.preventDefault();
  const picked = new FormData(event.currentTarget), list = document.querySelector('[name="list"]:checked').value, open = list === "anyone";
  const choice = { question: tidy($("question").value), list, byAda: !open && picked.get("count") !== "once" && document.querySelector('[name="count"]:checked').value === "ada", least: open ? 0 : Number($("least").value) };
  const time = Number($("time").value);
  busy("Setting up the ballot…", async () => {
    const terms = checkTerms(choice), keeper = randomScalar(), invitations = [random(), random()], from = now();
    const args = [termsId(terms), BigInt(from + time), BigInt(from + 2 * time), invitations.map((each) => invitationHash(each)), publicKeyOf(keeper)];
    const { deploy } = await import("../src/send.mjs");
    let where;
    await deploy({ api, network: NETWORK, contract: openContract, prover: await proving(), args, onAddress: (at) => { where = at; book.note(at, { terms, keeper, invitations }); }, onStep: (step) => say(STEPS[step]) })
      .catch((error) => { if (error.step !== "send") book.forget(where); throw error; });
    for (const until = Date.now() + 180_000; ;) {
      try { await look({ address: where, terms }); break; } catch (error) { if (Date.now() > until) throw error; }
      await new Promise((resolve) => setTimeout(resolve, 3000));
    }
    starting = false;
    history.replaceState(null, "", ballotLink(page(), where, terms));
    $("start").reset();
    say("Your ballot is open. You hold the first key.");
  });
});

/** wallet: one of the browser's Cardano wallets, or nothing for a made-up one. */
const signIn = (wallet) => busy(wallet ? `Waiting for ${wallet.name}…` : "Making up a wallet…", async () => {
  const { address, terms } = here, { tag } = LISTS[terms.list];
  const [{ readWalletAnswer, signInText }, { practiceSign, practiceWallet }] = await Promise.all([import("../src/cardano.mjs"), import("../src/made-up.mjs")]);
  const made = !wallet && practiceWallet(), who = wallet ? await connectCardano(wallet.id) : made;
  if (tag && who.tag !== tag) throw new Error(`This ballot is for wallets on ${tag === 0xe1 ? "Cardano’s main network" : "Preprod, a Cardano test network"}. Yours is on ${tag === 0xe1 ? "a test network. Switch it to mainnet, sign, and switch it back to Preview to send it" : "the main network"}.`);
  const own = stakeAddress(who.hash, who.tag), size = LISTS[terms.list].fingerprint ? await listOf(terms).find(who.hash) : terms.least;
  if (size === undefined || size < terms.least) throw new Error(`${short(own)} can’t vote here. It takes at least ${number(weightOf(terms.least))} ADA staked when epoch ${terms.list.split("-")[1]} began.`);
  if (here.view.voters.some(({ hash, tag: on }) => stakeAddress(hash, on) === own)) throw new Error(`${short(own)} has already signed in, so it can’t again. If that was in another browser, vote from there.`);
  // One ticket per ballot and browser, whatever was tried before. A sign-in may still be on its way.
  const ticket = book.of(address).ticket ?? newTicket(), text = signInText(address, ticketFor(ticket));
  say("Sign the short text in your Cardano wallet. It can’t move anything.");
  const { post } = readWalletAnswer(wallet ? await who.sign(text) : practiceSign(made, text), who, text);
  // Kept until it's on Midnight, so nobody has to sign twice.
  book.note(address, { terms, ticket, signed: { post, own } });
  if (api) return sendSignIn(); else say("");
});
/** Puts the signature on Midnight, where everybody checks it. */
async function sendSignIn() {
  const { signed: { post, own } } = book.of(here.address);
  try {
    await send({
      circuit: "signIn", args: [post], privateState: {},
      landed: ({ ledger }) => [...ledger.signIns].some(([, { ticket, key }]) => same(ticket, post.ticket) && same(key, post.key)),
    });
  } catch (error) {
    // The same wallet may have been on mainnet to sign. It has to connect again.
    if (onMainnet(here)) api = undefined;
    throw error;
  }
  book.note(here.address, { signed: undefined });
  await look();
  say(`${short(own)} is signed in.`);
}
const onMainnet = ({ terms }) => LISTS[terms.list].tag === 0xe1;
const same = (a, b) => a.every((byte, i) => byte === b[i]);

const takeKey = () => busy("Making your key…", async () => {
  const { address, terms, invited } = here, kept = book.of(address).keeper, keeper = kept ?? randomScalar(), slot = BigInt(invited.slot), key = publicKeyOf(keeper);
  book.note(address, { terms, keeper });
  await send({ circuit: "beKeeper", args: [slot], privateState: { invitation: invited.invitation, keeperSecret: keeper }, landed: ({ ledger }) => ledger.keepers.member(slot) && ledger.keepers.lookup(slot).x === key.x },
    () => { if (!kept) book.note(address, { keeper: undefined }); });
  await look();
  say("You hold a key. Come back in this browser after voting ends.");
});

$("booth").addEventListener("submit", (event) => {
  event.preventDefault();
  const picked = document.querySelector('[name="choice"]:checked');
  if (!picked) return say("Mark one box first.", true);
  busy(STEPS.proving, async () => {
    const { ticket } = book.of(here.address), { voters, roll } = await look(), place = placeOf(voters, ticket), marker = ballotMarker(ticket);
    await send({ circuit: "vote", privateState: { ticketSecret: ticket, ticketWeight: place.weight, rollPath: roll.path(place.index), choice: CHOICES.indexOf(picked.value), locks: randomLocks() }, landed: ({ ledger }) => ledger.ballots.member(marker) });
    picked.checked = false;
    await look();
    say("Your vote is in, locked. This browser doesn’t remember what you chose.");
  });
});

const turnKey = () => busy(STEPS.proving, async () => {
  const { keeper } = book.of(here.address), { ballots } = await look(), slot = keeperSlot(here.view, keeper), hints = addVotes(ballots).map(({ hint }) => hint);
  await send({ circuit: "openTotal", args: [slot, hints], privateState: { keeperSecret: keeper }, landed: ({ ledger }) => ledger.opened.member(slot) && ledger.opened.lookup(slot).hints.every(({ x }, k) => x === hints[k].x) });
  await look();
  say(here.view.totals ? "That was the second key, so here is the result." : "Your key is turned. One more keeper has to do this.");
});

// ---- What they see ----------------------------------------------------------------------------

function nextStep() {
  const { view, terms, invited } = here, mine = book.of(here.address), place = mine.ticket && placeOf(view.voters, mine.ticket), slot = keeperSlot(view, mine.keeper);
  const key = invited && slot === undefined && !view.keepers.has(BigInt(invited.slot)) && ["signing", "keepers", "voting"].includes(view.stage) ? button("Take the key", takeKey, "primary") : undefined;
  const extra = invited && slot !== undefined && Number(slot) !== invited.slot && !view.keepers.has(BigInt(invited.slot)) ? `This link is for the ${KEEPERS[invited.slot].toLowerCase()} keeper. Nobody should hold two keys, so send it to somebody else. ` : "";
  const asked = extra || (key ? "You’ve been asked to keep one of the three keys. After voting, you come back to this browser and turn it. " : "");
  const holds = slot === undefined ? "" : ` You hold the ${KEEPERS[slot].toLowerCase()} key, so come back ${view.stage === "voting" ? "after that" : `after voting ends ${moment(view.votingEnds)}`}.`;
  switch (view.stage) {
    case "signing": {
      if (place) return { text: `${extra}You’re signed in${terms.byAda ? `, and your vote will count as ${number(place.weight)} ADA` : ""}. Voting starts ${moment(view.signInEnds)}. Come back to this browser then.${holds}`, act: key && [key] };
      if (mine.signed) return {
        text: `${asked}${short(mine.signed.own)} has signed. ${api ? "Now send the signature to Midnight" : "The signature still has to go to Midnight"}, where everyone can check it.${holds}`,
        act: [...(key ? [key] : []), button("Send the sign-in", () => busy(STEPS.proving, sendSignIn), key ? "plain" : "primary"), button("Use another Cardano wallet", () => { book.note(here.address, { signed: undefined }); render(); }, "plain")],
      };
      const act = [...(key ? [key] : []), ...findCardanoWallets().map((wallet) => button(`Sign in with ${wallet.name}`, () => signIn(wallet), key ? "plain" : "primary")), ...(terms.list === "anyone" ? [button(`Sign in with ${MADE_UP}`, () => signIn(), "plain")] : [])];
      const who = terms.list === "anyone" ? "any Cardano wallet, even an empty one" : `a wallet that had ${number(weightOf(terms.least))} ADA or more staked when ${terms.list === "mainnet-677" ? "epoch 677" : "Preprod’s epoch 333"} began`;
      return { text: `${asked}Sign in with ${who}. Everyone will see that it signed in, and nobody will see how it votes.${onMainnet(here) && !api ? " One wallet can do both jobs: sign while it’s on mainnet, then switch it to Preview and connect it." : ""}${holds}${act.some((each) => each !== key) ? "" : " This browser has no Cardano wallet."}`, act, early: onMainnet(here) ? act.filter((each) => each !== key) : [] };
    }
    case "keepers": {
      const missing = [1n, 2n].filter((each) => !view.keepers.has(each)).map((each) => KEEPERS[each].toLowerCase());
      return { text: `${asked}It’s time to vote, but the ${missing.join(" and the ")} keeper ${missing.length > 1 ? "haven’t" : "hasn’t"} taken ${missing.length > 1 ? "their keys" : "their key"} yet. Nobody can vote until then.`, act: key && [key] };
    }
    case "voting":
      if (!place) return { text: `Signing in is over. ${view.voters.length === 1 ? "One wallet" : `${number(view.voters.length)} wallets`} can vote until ${moment(view.votingEnds)}.${holds}` };
      if (hasVoted(view, mine.ticket)) return { text: `Your vote is in, as ballot ${nameOf(ballotMarker(mine.ticket))}. Voting ends ${moment(view.votingEnds)}.${holds}` };
      return { text: `Mark one box. Voting ends ${moment(view.votingEnds)}.${holds}`, booth: place };
    case "opening": {
      const left = 2 - view.opened.size;
      if (slot !== undefined && !view.opened.has(Number(slot))) return { text: `Voting is over. ${left === 2 ? "Two keepers have to turn their keys." : "One more key opens the result."} You have one.`, act: [button("Turn your key", turnKey)] };
      return { text: `Voting is over. ${left === 2 ? "Now two of the three keepers have to come back and turn their keys." : "One key is turned. Another keeper has to come back and turn theirs."}` };
    }
    case "done": {
      const { yes, no } = view.totals, same = CHOICES.filter((choice) => view.totals[choice]).length === 1;
      return { text: `${yes === no ? "It’s a tie." : `The answer is ${yes > no ? "yes" : "no"}.`} ${same ? "Everyone said the same, so this time it’s no secret." : ""} Your browser checked every sign-in, added up the ${view.ballots.length} locked votes and read only the sum.`.replace(/ {2,}/g, " ") };
    }
    default: return { text: !view.voters.length ? "Nobody signed in in time, so there was no vote." : view.keepers.size < 3 ? "Not all keepers took their keys, so nobody could vote." : `${view.ballots.length ? `Only ${view.ballots.length === 1 ? "one person" : "two people"} voted` : "Nobody voted"}. It takes ${FEWEST} votes to open a sum without giving them away.` };
  }
}
const nameOf = (marker) => marker.toString(16).padStart(64, "0").slice(0, 8);

function renderLinks() {
  const { address, terms, view } = here, { invitations } = book.of(address), early = view.stage === "signing";
  const copy = (words, keeper) => button(words, async (event) => {
    const link = ballotLink(page(), address, terms, keeper), { target } = event;
    try { await navigator.clipboard.writeText(link); target.textContent = "Copied"; setTimeout(() => { target.textContent = words; }, 1600); } catch { say(link); }
  }, "plain");
  const rows = [];
  if (early || view.totals) rows.push(make("li", {}, make("p", {}, make("b", { textContent: early ? "For voters" : "The result" }), early ? " Post it wherever they are." : " Anyone with the link can check it."), copy("Copy the link")));
  if (invitations && ["signing", "keepers"].includes(view.stage)) for (const slot of [1, 2]) if (!view.keepers.has(BigInt(slot))) rows.push(make("li", {}, make("p", {}, make("b", { textContent: `For the ${KEEPERS[slot].toLowerCase()} keeper` }), " Send it to one person, and to nobody else."), copy("Copy their link", { slot, invitation: invitations[slot - 1] })));
  $("links").hidden = !rows.length;
  $("links").replaceChildren(make("ul", {}, ...rows));
}

const KEY = '<svg viewBox="0 0 64 28" aria-hidden="true"><circle cx="13" cy="14" r="9.5"/><circle cx="13" cy="14" r="3.5"/><path d="M22.5 14H59v8M50 14v6"/></svg>';
function renderSeen() {
  const { view, terms, address } = here, mine = book.of(address), own = mine.ticket && placeOf(view.voters, mine.ticket), counted = new Set(view.ballots.map(({ marker }) => marker));
  $("keys").replaceChildren(...KEEPERS.map((name, slot) => {
    const held = view.keepers.has(BigInt(slot)), turned = view.opened.has(slot), item = make("li", { className: turned ? "turned" : held ? "held" : "free" });
    item.innerHTML = KEY;
    item.append(make("b", { textContent: `${name} key${keeperSlot(view, mine.keeper) === BigInt(slot) ? " (yours)" : ""}` }), make("small", { textContent: turned ? "Turned" : held ? "Held" : "Not taken yet" }));
    return item;
  }));
  const people = own ? [own, ...view.voters.filter((each) => each.ticket !== own.ticket)] : view.voters;
  const rows = people.slice(0, 6).map((voter) => make("li", {}, make("span", { textContent: `${short(stakeAddress(voter.hash, voter.tag))}${voter === own ? " (you)" : ""}` }), make("span", { textContent: terms.byAda ? `${number(voter.weight)} ADA` : "1 vote" })));
  const votes = view.ballots.map(({ marker }) => marker), first = mine.ticket && ballotMarker(mine.ticket);
  const slips = (counted.has(first) ? [first, ...votes.filter((each) => each !== first)] : votes).slice(0, 8).map((marker) => make("li", {}, make("span", { textContent: `${nameOf(marker)}${marker === first ? " (yours)" : ""}` }), make("span", { className: "redacted", textContent: "abstain", ariaHidden: "true" })));
  $("seen").replaceChildren(
    make("h3", { textContent: `${number(view.voters.length)} ${view.voters.length === 1 ? "wallet" : "wallets"} signed in` }),
    ...(rows.length ? [make("ul", {}, ...rows)] : [make("p", { className: "fine", textContent: "Nobody yet." })]),
    ...(people.length > 6 ? [make("p", { className: "fine", textContent: `and ${number(people.length - 6)} more` })] : []),
    ...(view.refused ? [make("p", { className: "fine", textContent: `${number(view.refused)} more ${view.refused === 1 ? "sign-in doesn’t" : "sign-ins don’t"} count: a wrong signature, a wallet that isn’t on the list, or one that signed in twice.` })] : []),
    ...(view.stage === "signing" ? [] : [make("h3", { textContent: `${number(votes.length)} locked ${votes.length === 1 ? "vote" : "votes"}` }), make("ul", { className: "slips" }, ...slips), ...(votes.length > 8 ? [make("p", { className: "fine", textContent: `and ${number(votes.length - 8)} more` })] : [])]),
  );
}

function renderEmpty() {
  $("keys").replaceChildren();
  $("seen").replaceChildren(make("p", { className: "empty", textContent: "Nothing yet. Once a ballot is open, you see who signed in and how many locked votes there are. You never see a vote." }));
}

function render() {
  const all = Object.entries(book.all()).filter(([address]) => starting || address !== here?.address), table = here && !starting;
  $("start").hidden = Boolean(table);
  $("ballot").hidden = !table;
  $("links").hidden = true;
  $("start-button").hidden = !api;
  let needed = true;
  if (table) {
    const { view, terms } = here, { text, act = [], early = [], booth } = nextStep();
    const names = { signing: "Signing in", keepers: "Waiting for a keeper", voting: "Voting", opening: "Counting", done: "Result", over: "Closed" };
    $("kind").textContent = names[view.stage];
    $("when").textContent = view.stage === "signing" ? `until ${moment(view.signInEnds)}` : ["voting", "keepers"].includes(view.stage) ? `until ${moment(view.votingEnds)}` : moment(view.votingEnds);
    $("asked").textContent = terms.question;
    $("next").textContent = text;
    needed = Boolean(act.length || booth);
    $("act").replaceChildren(...(api ? act : early));
    $("booth").hidden = !api || !booth;
    $("alone").textContent = booth && terms.byAda && view.voters.filter(({ weight }) => weight === booth.weight).length === 1 ? `Nobody else here counts as ${number(booth.weight)} ADA. Once the totals are open, people may work out how you voted.` : "";
    $("totals").replaceChildren(...(view.totals ? [bars(view.totals, terms.byAda ? undefined : "vote")] : []));
    renderLinks();
    renderSeen();
  } else {
    $("kind").textContent = "New ballot";
    $("when").textContent = "Preview test network";
    renderEmpty();
  }
  $("connect").hidden = Boolean(api) || !needed;
  $("why").textContent = table ? $("act").children.length ? "To send it you need a Midnight wallet on Preview. It pays the test fee." : "First connect a Midnight wallet that’s set to Preview. It pays the test fee and sends what you do here." : "Connect a Midnight wallet to start it. It pays the test fee.";
  $("mine").hidden = !all.length && !table;
  $("mine-title").hidden = !all.length;
  $("mine-list").replaceChildren(
    ...all.filter(([, { terms }]) => terms).map(([address, { terms }]) => button(terms.question, () => busy("Looking on the test network…", async () => { await look({ address, terms }); starting = false; history.replaceState(null, "", ballotLink(page(), address, terms)); say(""); }), "slipper")),
    ...(table ? [button("Start another ballot", () => { starting = true; say(""); render(); }, "slipper")] : []));
  if (working) for (const each of document.querySelectorAll("#room button, #room input")) each.disabled = true;
}

function listWallets() {
  const found = findMidnightWallets();
  $("no-wallet").hidden = found.length > 0;
  $("midnight-wallets").replaceChildren(...found.map((wallet) => button(`Connect ${wallet.name}`, () => busy(`Waiting for ${wallet.name}…`, async () => {
    api = await connectWallet(wallet);
    say("");
  }))));
}

for (const each of document.querySelectorAll('[name="list"]')) each.addEventListener("change", () => { $("amounts").hidden = each.value === "anyone"; });
$("start").addEventListener("reset", () => { $("amounts").hidden = false; });

async function visit() {
  const link = readLink(location.hash);
  here = undefined;
  starting = false;
  say("");
  render();
  if (link?.broken) return say("This link is damaged. Ask for a new one, and copy all of it.", true);
  if (!link) return;
  say("Looking on the test network…");
  try {
    await look({ ...link, invited: link.keeper });
    say("");
  } catch (error) {
    console.warn(error);
    say(/no contract/.test(error?.message) ? "There is no ballot at this link on the test network. A new one can take a minute to show up." : explain(error), true);
  }
  render();
}

drawRosettes();
listWallets();
// Wallets can add themselves a moment after the page loads.
setTimeout(() => { if (!working) { if (!api) listWallets(); render(); } }, 1000);
addEventListener("hashchange", () => { if (!working) visit(); });
visit();
for (const each of document.querySelectorAll("[data-copy]")) each.addEventListener("click", async () => {
  try { await navigator.clipboard.writeText($(each.dataset.copy).textContent); $("copied").textContent = "Address copied"; each.textContent = "Copied"; setTimeout(() => { each.textContent = "Copy"; }, 1600); } catch { each.textContent = "Select and copy"; }
});
setInterval(() => {
  if (document.hidden || working || !here || starting || now() - looked < 8) return;
  looked = now();
  const before = here, shows = ({ view: { stage, voters, refused, keepers, ballots, opened } }) => [stage, voters.length, refused, keepers.size, ballots.length, opened.size].join();
  read(before).then((after) => {
    if (working || here !== before || shows(after) === shows(before)) return;
    here = after;
    if (after.view.stage !== before.view.stage) say("");
    render();
  }).catch(() => {});
}, 1000);
