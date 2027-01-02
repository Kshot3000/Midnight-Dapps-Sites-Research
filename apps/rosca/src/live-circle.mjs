// A real savings circle on Midnight's Preview network. Two to eight people pay
// whoever's turn it is, wallet to wallet, in private test dollars. Payments that
// were on time add up to a record that somebody can show a lender.
import { Buffer } from "buffer/";
import { openBook } from "./book.mjs";
import { TEST_DOLLARS, nameKey, questionKey, realCircle, seatKey, startedWith, termsKey, testDollars } from "./contracts.mjs";
import { portrait } from "./jars.mjs";
import { answerLink, askLink, circleLink, publicKey, readLink } from "./links.mjs";
import { connectWallet, findWallets } from "./midnight-wallet.mjs";
import { SAID_NO_CODES, explain } from "./reasons.mjs";
import { choose, isFresh, makeSeat, nameBytes, places, quotient, readCircle, receiptsOf, sealNumber, seatFor, secretNumber, titleBytes } from "./seats.mjs";

globalThis.Buffer ??= Buffer; // Midnight's runtime needs it as soon as a contract makes a coin, and browsers have none.

const $ = (id) => document.getElementById(id);
const NETWORK = "preview", book = openBook();
const fromHex = (hex) => Uint8Array.from(hex.match(/../g) ?? [], (pair) => Number.parseInt(pair, 16));
const STEPS = {
  proving: "Making the proof in your browser. It takes about half a minute.",
  sending: "Approve it in your wallet.",
  waiting: "Your wallet is still finishing its last transaction. Trying again in a minute.",
  submitting: "Sent. Waiting for the network to confirm it.",
  again: "Somebody in the circle got in first. Making your proof again. If you’ve already approved one, your wallet will ask once more.",
};
const PACES = { 3600: "hour", 86400: "day", 604800: "week", 2592000: "month" };
const random = () => crypto.getRandomValues(new Uint8Array(32));
const money = (value) => Number(value).toLocaleString("en-US");
const dollars = (value) => `${money(value)} test ${Number(value) === 1 ? "dollar" : "dollars"}`;
const day = (seconds) => new Date(Number(seconds) * 1000).toLocaleDateString("en-US", { day: "numeric", month: "long", year: "numeric" });
const moment = (seconds, pace) => new Date(Number(seconds) * 1000).toLocaleString("en-US", { weekday: "short", day: "numeric", month: "long", ...pace < 604800 && { hour: "numeric", minute: "2-digit" } });
const list = (names) => names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
const now = () => Math.floor(Date.now() / 1000);
const same = (a, b) => a.length === b.length && a.every((byte, i) => byte === b[i]);
const page = () => `${location.origin}${location.pathname}`;
const say = (text, bad = false) => { $("circle-status").textContent = text; if (bad) $("circle-status").dataset.tone = "error"; else delete $("circle-status").dataset.tone; };

let api, prover, chain, purse, working = false, looked = 0;
let side = "saver";        // saver or lender
let here;                  // the circle on the table: { address, key, record, view, me }
let starting = false;      // filling in the form for another circle
let question, verdict;     // what a lender asked, and what became of it
const known = new Set();   // circles whose contract has been checked

const proving = async () => (prover ??= (await import("./prover.mjs")).openProver());
const read = (address) => chain.readContract(NETWORK, address);
/** Throws unless this is a circle with this page's rules, which nobody can change. */
async function genuine(address, record) {
  if (known.has(address)) return;
  const [{ inspect, checkStart }, first] = await Promise.all([import("./send.mjs"), chain.readFirst(NETWORK, address)]), ours = { contract: realCircle, prover: await proving() };
  await inspect(record, ours);
  await checkStart(first, { ...ours, args: startedWith });
  known.add(address);
}

async function busy(text, work) {
  if (working) return;
  working = true;
  const controls = () => document.querySelectorAll("#real button, #real input");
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
async function send(contract, address, options, { unsent = () => {} } = {}) {
  const { call } = await import("./send.mjs");
  let sent = false;
  try {
    await call({ api, network: NETWORK, contract, address, prover: await proving(), ...options, onStep: (step) => { sent ||= step === "submitting"; say(STEPS[step]); } });
  } catch (error) { if (!sent || SAID_NO_CODES.includes(error.code)) unsent(); throw error; }
}
const myKeys = async () => { const keys = await api.getShieldedAddresses(); return { coinPublicKey: publicKey(keys.shieldedCoinPublicKey), encryptionPublicKey: publicKey(keys.shieldedEncryptionPublicKey) }; };
const inWallet = async () => BigInt((await api.getShieldedBalances())[TEST_DOLLARS.color] ?? 0);
const copy = async (text, thanks) => { try { await navigator.clipboard.writeText(text); say(thanks); } catch { say(text); } };
const button = (words, run, className = "button") => { const item = Object.assign(document.createElement("button"), { type: "button", className, textContent: words }); item.addEventListener("click", run); return item; };
const line = (tag, text, className = "") => Object.assign(document.createElement(tag), { textContent: text, className });
/** The time for the contract. The network's clock can be a little behind this one. */
const stamp = ({ block }) => BigInt(Math.min(now(), Math.floor(block.timestamp / 1000)));

// ---- The circle -----------------------------------------------------------------------------------

async function look(address = here.address, key = here.key) {
  const record = await read(address);
  await genuine(address, record);
  const view = await readCircle(record.ledger, key), mine = book.circles()[address];
  const me = seatFor(view, mine?.secret);
  // Nobody can be in a list that the contract shows as empty.
  if (!me && !view.ready && !isFresh(record.ledger)) throw new Error("Something in this circle doesn’t add up, so don’t pay into it. Ask for a new link.");
  here = { address, key, record: record.ledger, view, me };
  looked = now();
}
const nameOf = (number) => here.view.seats[number].name;
const first = (name) => name.split(" ")[0];
/** How somebody is called in a sentence. The whole name when two people share a first one. */
const called = (number) => { const name = nameOf(number); return here.view.seats.filter((each) => first(each.name) === first(name)).length > 1 ? name : first(name); };
const linkOf = ({ address, key }) => circleLink(page(), address, key);

$("circle-open").addEventListener("submit", (event) => {
  event.preventDefault();
  const title = $("circle-title").value, name = $("circle-host").value, size = $("circle-size").valueAsNumber, pace = Number(document.querySelector('[name="circle-pace"]:checked').value);
  busy("Setting up the circle…", async () => {
    nameBytes(name); // Says so if the name doesn't fit.
    const key = { link: secretNumber(), amount: BigInt(Math.floor($("circle-amount").valueAsNumber)) }, secret = random(), draw = secretNumber();
    const { seat, note } = await makeSeat({ name, secret, number: 0, link: key.link, wallet: await myKeys() }), { deploy } = await import("./send.mjs");
    let where;
    await deploy({
      api, network: NETWORK, contract: realCircle, prover: await proving(),
      args: [fromHex(TEST_DOLLARS.color), titleBytes(title), termsKey(key.amount, key.link), BigInt(size), BigInt(pace), seatKey(seat), note, sealNumber(draw, 0)],
      onAddress: (at) => { where = at; book.note(at, { title: title.trim(), key, secret, draw }); }, onStep: (step) => say(STEPS[step]),
    }).catch((error) => { if (error.step !== "send") book.forget(where); throw error; });
    await chain.waitFor(NETWORK, where, () => true);
    await look(where, key);
    starting = false;
    event.target.reset();
    say("Your circle is open, and you have the first seat. Now send the link to the others.");
  });
});

$("circle-join").addEventListener("submit", (event) => {
  event.preventDefault();
  const name = $("circle-who").value, { address, key } = here;
  busy("Taking your seat…", async () => {
    nameBytes(name);
    // A try that may still be on its way keeps its secrets, so the seat isn't lost.
    const kept = book.circles()[address], secret = kept?.secret ?? random(), draw = kept?.draw ?? secretNumber(), wallet = await myKeys();
    book.note(address, { title: here.view.title, key, secret, draw });
    await send(realCircle, address, {
      calls: async ({ ledger }) => {
        const number = Number(ledger.joined), { seat, note } = await makeSeat({ name, secret, number, link: key.link, wallet });
        return [{ circuit: "join", args: [note], privateState: { ...key, memberSecret: secret, mySeat: seat, myNumber: draw } }];
      },
      landed: async ({ ledger }) => Boolean(seatFor(await readCircle(ledger, key), secret)),
    }, { unsent: () => { if (!kept) book.forget(address); } });
    await look();
    say(here.view.ready ? "You have the last seat. Now everyone opens their secret number." : "You have a seat. When everyone is here, the draw can start.");
  });
});

const showNumber = () => busy(STEPS.proving, async () => {
  const { draw } = book.circles()[here.address], { number } = here.me;
  await send(realCircle, here.address, {
    calls: (chain) => [{ circuit: "show", args: [BigInt(number), stamp(chain)], privateState: { myNumber: draw, quotient: quotient(chain.ledger, draw) } }],
    landed: ({ ledger }) => ledger.shown.member(BigInt(number)),
  });
  await look();
  say(here.view.started ? `The numbers are in. ${turnOf(here.view.rounds[0])} has the first turn.` : "Your number is open. The draw happens when the last one is.");
});
const turnOf = ({ receiver }) => receiver === here.me?.number ? "You" : called(receiver);

const payFor = ({ round, receiver }) => busy("Looking at your wallet…", async () => {
  const { amount, link } = here.key, { secret } = book.circles()[here.address], me = here.me, them = here.view.seats[receiver];
  purse = await inWallet();
  if (purse < amount) throw new Error(`You have ${dollars(purse)}, and this payment is ${money(amount)}. Get some more first.`);
  const { tag } = here.view.rounds[round - 1].payments.find(({ from }) => from === me.number);
  await send(realCircle, here.address, {
    calls: (chain) => [{ circuit: "pay", args: [BigInt(round), stamp(chain)], privateState: { link, amount, memberSecret: secret, mySeat: me.seat, seatPath: chain.ledger.seatTree.findPathForLeaf(me.leaf), theirSeat: them.seat, coinNonce: random() } }],
    payees: [them], landed: ({ ledger }) => ledger.paid.member(tag),
  });
  await look();
  const { late } = here.view.rounds[round - 1].payments.find(({ from }) => from === me.number);
  say(`${dollars(amount)} went straight to ${called(receiver)}’s wallet.${late ? " It was late, so it settles the round but doesn’t count for your record." : ""}`);
  purse = await inWallet().catch(() => purse);
});

const takeDollars = () => busy("Getting test dollars…", async () => {
  const before = await inWallet(), keys = await myKeys();
  await send(testDollars, TEST_DOLLARS.address, {
    calls: [{ circuit: "take", args: [], privateState: { freshNonce: random(), payTo: { bytes: fromHex(keys.coinPublicKey) } } }], payees: [keys],
    landed: async () => { purse = await inWallet(); return purse > before; },
  });
  say("10,000 test dollars are in your wallet. It shows them as a private token without a name.");
});

/** What whoever is here has to do next: { text, act } */
function nextStep() {
  const { view, me } = here, left = view.size - view.seats.length;
  const invite = button("Copy the circle’s link", () => copy(linkOf(here), "Link copied. Send it only to the people you save with: it opens the names and the payments."), left ? "button primary big" : "button");
  if (!me) return { text: view.ready ? "Every seat is taken." : `${view.seats.map(({ name }) => name).length === 1 ? `${nameOf(0)} is` : `${list(view.seats.map(({ name }) => name))} are`} waiting for ${left === 1 ? "one more person" : `${left} more people`}.` };
  if (left) return { text: `Waiting for ${left === 1 ? "one more person" : `${left} more people`}.`, act: [invite] };
  if (!view.started) {
    const closed = view.seats.filter(({ number }) => !view.shown.includes(number));
    if (closed.some(({ number }) => number === me.number)) return { text: "Everyone is here. You each sealed a secret number when you sat down. Added up, they decide who goes first.", act: [button("Open my secret number", showNumber, "button primary big")] };
    return { text: `Waiting for ${list(closed.map(({ number }) => called(number)))} to open ${closed.length === 1 ? "a secret number" : "their secret numbers"}.`, act: [invite] };
  }
  const owed = view.rounds.filter(({ payments }) => payments.some(({ from, at }) => from === me.number && !at)), due = owed[0];
  if (!due) return { text: view.rounds.every(({ payments }) => payments.every(({ at }) => at)) ? "Everyone has paid, and everyone has had the pot. This circle is complete." : "You’ve paid for every round. Now it’s up to the others.", act: [invite] };
  const late = due.due < now();
  return {
    text: `Round ${due.round} is ${called(due.receiver)}’s. ${late ? `You were due to pay by ${moment(due.due, view.pace)}.` : `Pay by ${moment(due.due, view.pace)}, and it counts for your record.`}`,
    act: [button(`Pay ${called(due.receiver)} ${dollars(view.amount)}`, () => payFor(due), "button primary big")], paying: true,
  };
}

function renderSaver() {
  const circles = Object.entries(book.circles()), table = here && !question && !starting;
  $("circle-question").hidden = !question;
  if (question) {
    $("circle-asked").textContent = `Did ${question.name} pay in at least ${dollars(question.minimum)} on time since ${day(question.since)}?`;
    $("circle-answer").replaceChildren(...(api ? [verdict === "answered" ? button("Copy the link to your answer", () => copy(answerLink(page(), here.address, question), "Copied. Send it to whoever asked.")) : button("Answer yes", answer, "button primary big")] : []));
  }
  $("circle-mine").hidden = Boolean(question) || !circles.length;
  $("circle-mine").replaceChildren(...circles.map(([address, { title, key }]) => {
    const item = button(title, () => busy("Looking on the test network…", async () => { starting = false; await look(address, key); say(""); }));
    item.setAttribute("aria-pressed", String(Boolean(table) && here.address === address));
    return item;
  }), ...(api && !starting ? [button("Start another circle", () => { starting = true; say(""); render(); }, "plain")] : []));
  $("circle-open").hidden = Boolean(question) || !api || Boolean(here && !starting);
  $("circle-table").hidden = !table;
  if (!table) return;

  const { view, me } = here, turn = view.rounds.find(({ payments }) => payments.some(({ at }) => !at));
  $("circle-name").textContent = view.title;
  $("circle-terms").textContent = `${view.size} people. Each round lasts ${view.pace === 3600 ? "an hour" : PACES[view.pace] ? `a ${PACES[view.pace]}` : `${Math.round(view.pace / 3600)} hours`}, and everyone pays ${dollars(view.amount)} to whoever’s turn it is.`;
  $("circle-jars").style.setProperty("--across", Math.min(4, view.size));
  $("circle-jars").style.setProperty("--narrow", view.size === 4 ? 2 : Math.min(3, view.size));
  $("circle-jars").replaceChildren(...Array.from({ length: view.size }, (_, number) => {
    const person = view.seats[number], item = line("li", "", person ? "" : "empty");
    if (!person) { item.append(line("span", "Free seat")); return item; }
    const got = view.rounds.find(({ receiver }) => receiver === number)?.payments.filter(({ at }) => at).length ?? 0;
    const behind = view.rounds.some(({ due, payments }) => due < now() && payments.some(({ from, at }) => from === number && !at));
    const art = line("div", "", "portrait");
    art.innerHTML = portrait(number, { mood: behind ? "sad" : turn?.receiver === number ? "won" : "glad", coins: got * 30 });
    const you = number === me?.number, all = got === view.size - 1;
    const [mine, theirs] = !view.ready ? ["Your seat", "Has a seat"] : !view.started ? view.shown.includes(number) ? ["Your number is open", "Number is open"] : ["Your number is sealed", "Number is sealed"]
      : behind ? ["You owe a payment", "Owes a payment"] : turn?.receiver === number ? ["It’s your turn", "Has the turn"] : all ? [`You got ${money(view.amount * BigInt(got))}`, `Got ${money(view.amount * BigInt(got))}`] : ["You’re up to date", "Is up to date"];
    item.append(art, line("b", person.name), line("span", you ? mine : theirs));
    return item;
  }));
  $("circle-join").hidden = Boolean(me) || view.ready || !api;
  const { text, act = [], paying } = nextStep();
  $("circle-next").textContent = text;
  $("circle-act").replaceChildren(...(api ? act : []));
  const short = paying && api && purse !== undefined;
  $("circle-purse").replaceChildren(...(short ? [line("span", `You have ${dollars(purse)}.`), ...(purse < view.amount ? [button("Get 10,000 test dollars", takeDollars)] : [])] : []));
  $("circle-rounds").replaceChildren(...view.rounds.map(({ round, receiver, due, payments }) => {
    const item = line("li", "", turn?.round === round ? "now" : ""), who = line("ul", "", "paid");
    item.append(line("b", `${nameOf(receiver)} gets ${money(view.amount * BigInt(view.size - 1))}`), line("small", `by ${moment(due, view.pace)}`));
    who.append(...payments.map(({ from, at, late }) => {
      const state = !at ? due < now() ? "missing" : "open" : late ? "late" : "done";
      const chip = line("li", `${called(from)} ${{ missing: "hasn’t paid", open: "", late: "paid late", done: "paid" }[state]}`.trim());
      chip.dataset.state = state;
      return chip;
    }));
    item.append(who);
    return item;
  }));
  const receipts = me ? receiptsOf(view, here.record, me) : [];
  $("circle-record").textContent = receipts.length ? `Your record here: ${receipts.length === 1 ? "one payment" : `${receipts.length} payments`} on time, ${dollars(receipts.reduce((sum, { amount }) => sum + amount, 0n))} in all. If a lender sends you a question, you can answer it without showing them this page.` : "";
}

// ---- A lender's question --------------------------------------------------------------------------

const keyOf = ({ name, minimum, since, nonce }) => questionKey(nameKey(nameBytes(name)), minimum, since, nonce);
/** The receipts that answer the question, from the first of this browser's circles that can. */
async function whoCanAnswer() {
  for (const [address, { key }] of Object.entries(book.circles())) {
    try { await look(address, key); } catch { continue; }
    if (!here.me || !same(nameBytes(here.me.name), nameBytes(question.name))) continue;
    if (here.record.answers.member(keyOf(question))) verdict = "answered";
    const picked = choose(receiptsOf(here.view, here.record, here.me), question);
    if (picked) return picked;
  }
  return undefined;
}
const answer = () => busy("Looking at your payments…", async () => {
  const picked = await whoCanAnswer();
  if (verdict === "answered") return say("You’ve already said yes to this.");
  if (!picked) throw new Error(await cannot());
  const { address } = here, { secret } = book.circles()[address], { name, minimum, since, nonce } = question;
  await send(realCircle, address, {
    calls: ({ ledger }) => [{ circuit: "prove", args: [nameKey(nameBytes(name)), minimum, since, nonce], privateState: { memberSecret: secret, chosen: places(ledger, picked) } }],
    landed: ({ ledger }) => ledger.answers.member(keyOf(question)),
  });
  verdict = "answered";
  await copy(answerLink(page(), address, question), "That’s a yes. The link to your answer is copied, so send it to whoever asked.");
});
async function cannot() {
  if (!Object.keys(book.circles()).length) return "This browser has no seat in a circle. Open this link in the browser you save with.";
  if (here?.me && !same(nameBytes(here.me.name), nameBytes(question.name))) return `This question is about ${question.name}, and your seat says ${here.me.name}. Ask for a new link with that name.`;
  return "Your payments on time since that date don’t add up to that much in one circle, so there’s no yes to send. Whoever asked hears nothing.";
}

$("circle-ask").addEventListener("submit", (event) => {
  event.preventDefault();
  const name = $("circle-borrower").value.trim().replace(/\s+/g, " ");
  try {
    nameBytes(name);
    const asked = { name, minimum: BigInt($("circle-least").valueAsNumber), since: BigInt(now() - sinceDays() * 86_400), nonce: random() };
    book.noteQuestion(asked);
    copy(askLink(page(), asked), `Link copied. Send it to ${name}. Only payments from a seat with that name can answer it.`);
    event.target.reset();
  } catch (error) { say(explain(error), true); }
  render();
});

async function judge(address, asked) {
  verdict = undefined;
  const record = await read(address), { ledger } = record;
  await genuine(address, record);
  verdict = { yes: ledger.answers.member(keyOf(asked)), title: new TextDecoder().decode(ledger.title).replace(/\0+$/, ""), address, size: ledger.size, mine: book.questions().some((each) => keyOf(each) === keyOf(asked)) };
}
const sinceDays = () => Number(document.querySelector('[name="circle-since"]:checked').value);
/** What the answer will look like, while the question is being typed. */
function preview() {
  $("circle-yes").textContent = "Yes?";
  $("circle-about").textContent = `${$("circle-borrower").value.trim() || "Ada Moon"} paid in at least ${dollars(Math.floor($("circle-least").valueAsNumber || 0))} on time since ${day(now() - sinceDays() * 86_400)}`;
}
$("circle-ask").addEventListener("input", () => { if (verdict) { verdict = question = undefined; render(); } else preview(); });

function renderLender() {
  const judged = typeof verdict === "object";
  $("circle-verdict").dataset.state = judged ? verdict.yes ? "yes" : "no" : "open";
  $("circle-check").hidden = !judged;
  $("circle-stranger").hidden = !judged || verdict.mine;
  if (!judged) preview();
  else {
    $("circle-yes").textContent = verdict.yes ? "Yes" : "No answer";
    $("circle-about").textContent = `${question.name} paid in at least ${dollars(question.minimum)} on time since ${day(question.since)}`;
    $("circle-check").textContent = verdict.yes
      ? `The circle calls itself “${verdict.title}” and has ${verdict.size} seats. Anyone can open one, and one person can fill every seat and pay themselves. So talk to somebody else in it before you lend, and ask if this is their circle: ${verdict.address}`
      : "This circle has no answer to this question. It can take a minute to show up. Until then, take it as no answer.";
  }
  const asked = book.questions();
  $("circle-askedlist").hidden = !asked.length;
  $("circle-questions").replaceChildren(...asked.slice(-5).reverse().map((each) => {
    const item = line("li", `${each.name}: at least ${money(each.minimum)} on time since ${day(each.since)} `);
    item.append(button("Copy the link", () => copy(askLink(page(), each), `Link copied. Send it to ${each.name}.`), "plain"));
    return item;
  }));
}

// ---- Both -----------------------------------------------------------------------------------------

function render() {
  for (const tab of document.querySelectorAll("#circle-sides button")) tab.setAttribute("aria-pressed", String(tab.dataset.side === side));
  for (const each of ["saver", "lender"]) $(`circle-${each}-side`).hidden = each !== side;
  renderSaver(); renderLender();
  const table = side === "saver" && here && !question && !starting;
  $("circle-connect").hidden = Boolean(api) || side === "lender" || Boolean(table && here.view.ready && !here.me);
  // What the page says belongs next to the button that was pressed.
  const spot = table ? $("circle-todo") : $("circle-help-home");
  if ($("circle-help").parentElement !== spot) spot.append($("circle-help"));
  if (working) for (const each of document.querySelectorAll("#real button, #real input")) each.disabled = true;
}
for (const tab of document.querySelectorAll("#circle-sides button")) tab.addEventListener("click", () => { side = tab.dataset.side; say(""); render(); });

function listWallets() {
  const found = findWallets();
  $("circle-none").hidden = found.length > 0;
  $("circle-wallets").replaceChildren(...found.map((wallet) => button(`Connect ${wallet.name}`, () => busy(`Waiting for ${wallet.name}…`, async () => {
    api = await connectWallet(wallet);
    say(here ? "" : "Connected.");
    try { purse = await inWallet(); } catch { purse = 0n; }
  }), "button primary")));
}

async function visit() {
  const link = readLink(location.hash), [[address, last] = []] = Object.entries(book.circles()).slice(-1);
  here = question = verdict = undefined;
  starting = false;
  say("");
  if (link) {
    side = link.address && link.question ? "lender" : "saver";
    ({ question } = link);
    render();
    $("real").scrollIntoView({ behavior: "instant" });
    if (link.broken) return say("This link is damaged. Ask for a new one, and copy all of it.", true);
  } else {
    render();
    if (!last) return;
  }
  say("Looking on the test network…");
  try {
    if (side === "lender" && link) await judge(link.address, question);
    else if (question) { if (!await whoCanAnswer()) { say(await cannot(), true); return render(); } } else await look(link?.address ?? address, link?.key ?? last.key);
    say("");
  } catch (error) {
    console.warn(error);
    say(/no contract/.test(error?.message) ? "There is no circle at this link on the test network. A new one can take a minute to show up." : explain(error), true);
  }
  render();
}

export async function start() {
  chain = await import("./chain.mjs");
 
  listWallets();
  // Off in the page itself: a press before this file has loaded would be lost.
  for (const tab of document.querySelectorAll("#circle-sides button")) tab.disabled = false;
  // Wallets can add themselves a moment after the page loads.
  setTimeout(() => { if (!api) listWallets(); }, 1000);
  addEventListener("hashchange", () => { if (!working) visit(); });
  await visit();
  setInterval(() => {
    if (document.hidden || working || side !== "saver" || !here || starting || question || now() - looked < 8) return;
    looked = now();
    const before = here, shows = ({ view }) => JSON.stringify([view.seats.length, view.shown, view.rounds.map(({ payments }) => payments.map(({ at }) => Number(at ?? 0)))]);
    read(before.address).then(async (record) => {
      const view = await readCircle(record.ledger, before.key);
      if (working || here !== before || shows({ view }) === shows(before)) return;
      here = { ...before, record: record.ledger, view, me: seatFor(view, book.circles()[before.address]?.secret) };
      render();
    }).catch(() => {});
  }, 1000);
}
